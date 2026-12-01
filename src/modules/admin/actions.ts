"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getAuthorizedOfficer } from "@/lib/auth/authorization";
import { getOfficerIdentity } from "@/lib/auth/officer-identities";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const uuid=z.string().uuid();
const passwordSchema=z.string().min(12).max(256);

async function requireWebManager(){const officer=await getAuthorizedOfficer();if(!officer||officer.role!=="ADMIN"||officer.username!=="admin")throw new Error("Forbidden");return officer;}
function done(workspaceId:string,notice:string):never{revalidatePath(`/workspace/${workspaceId}`);redirect(`/workspace/${workspaceId}?notice=${encodeURIComponent(notice)}`);}
async function audit(admin:ReturnType<typeof createAdminClient>,actorId:string,action:string,targetUsername:string){const{error}=await admin.from("admin_audit_log").insert({actor_id:actorId,action,target_username:targetUsername});if(error)throw new Error("The operation completed but its audit entry failed.");}
async function resolveTarget(admin:ReturnType<typeof createAdminClient>,username:string){const identity=getOfficerIdentity(username);if(!identity)throw new Error("Unknown controlled officer identity.");const{data:account,error}=await admin.from("officer_accounts").select("id,username,is_active,unit_id").eq("username",identity.username).maybeSingle();if(error)throw new Error("Could not resolve the officer account.");return{identity,account};}

export async function provisionOfficerAction(formData:FormData){
  const parsed=z.object({workspaceId:uuid,username:z.string(),password:passwordSchema,passwordConfirmation:passwordSchema}).safeParse(Object.fromEntries(formData));
  if(!parsed.success||parsed.data.password!==parsed.data.passwordConfirmation)throw new Error("Invalid or mismatched password.");
  const actor=await requireWebManager();const admin=createAdminClient();const{identity,account}=await resolveTarget(admin,parsed.data.username);if(account)throw new Error("This officer account is already provisioned.");
  const{data:unit,error:unitError}=await admin.from("organizational_units").select("id").eq("code",identity.unitCode).single();if(unitError||!unit)throw new Error("Could not resolve the controlled organizational unit.");
  const{data:workspace,error:workspaceError}=await admin.from("workspaces").select("id").eq("unit_id",unit.id).eq("type",identity.primaryWorkspaceType).single();if(workspaceError||!workspace)throw new Error("Could not resolve the controlled workspace.");
  const{data:created,error:createError}=await admin.auth.admin.createUser({email:identity.email,password:parsed.data.password,email_confirm:true,app_metadata:{account_type:"officer",position_username:identity.username,role:identity.role,unit_code:identity.unitCode}});if(createError||!created.user)throw new Error("Supabase Auth could not create the officer.");
  const{error:accountError}=await admin.from("officer_accounts").insert({id:created.user.id,username:identity.username,role:identity.role,unit_id:unit.id,is_active:true});
  if(accountError){await admin.auth.admin.deleteUser(created.user.id);throw new Error("The controlled officer mapping could not be created.");}
  await audit(admin,actor.id,"account_provisioned",identity.username);done(parsed.data.workspaceId,`${identity.username} was provisioned.`);
}

export async function resetOfficerPasswordAction(formData:FormData){
  const parsed=z.object({workspaceId:uuid,username:z.string(),password:passwordSchema,passwordConfirmation:passwordSchema}).safeParse(Object.fromEntries(formData));if(!parsed.success||parsed.data.password!==parsed.data.passwordConfirmation)throw new Error("Invalid or mismatched password.");
  const actor=await requireWebManager();const admin=createAdminClient();const{identity,account}=await resolveTarget(admin,parsed.data.username);if(!account)throw new Error("Officer account is not provisioned.");
  const{error}=await admin.auth.admin.updateUserById(account.id,{password:parsed.data.password});if(error)throw new Error("Password reset failed.");await audit(admin,actor.id,"password_reset",identity.username);done(parsed.data.workspaceId,`${identity.username} password was reset and prior sessions were revoked.`);
}

export async function setOfficerActiveAction(formData:FormData){
  const parsed=z.object({workspaceId:uuid,username:z.string(),active:z.enum(["true","false"])}).safeParse(Object.fromEntries(formData));if(!parsed.success)throw new Error("Invalid account operation.");
  const actor=await requireWebManager();const admin=createAdminClient();const{identity,account}=await resolveTarget(admin,parsed.data.username);if(!account)throw new Error("Officer account is not provisioned.");const active=parsed.data.active==="true";
  if(identity.username==="admin"&&!active)throw new Error("The Web Manager account cannot deactivate itself.");
  const{error:authError}=await admin.auth.admin.updateUserById(account.id,{ban_duration:active?"none":"876000h"});if(authError)throw new Error("Supabase Auth account status update failed.");
  const{error:dbError}=await admin.from("officer_accounts").update({is_active:active}).eq("id",account.id);if(dbError){await admin.auth.admin.updateUserById(account.id,{ban_duration:active?"876000h":"none"});throw new Error("Officer activation status update failed.");}
  await audit(admin,actor.id,active?"account_activated":"account_deactivated",identity.username);done(parsed.data.workspaceId,`${identity.username} was ${active?"activated":"deactivated"}.`);
}

export async function invalidateOfficerSessionsAction(formData:FormData){
  const parsed=z.object({workspaceId:uuid,username:z.string()}).safeParse(Object.fromEntries(formData));if(!parsed.success)throw new Error("Invalid session operation.");
  const actor=await requireWebManager();const admin=createAdminClient();const{identity,account}=await resolveTarget(admin,parsed.data.username);if(!account)throw new Error("Officer account is not provisioned.");
  const{error}=await admin.auth.admin.updateUserById(account.id,{app_metadata:{account_type:"officer",position_username:identity.username,role:identity.role,unit_code:identity.unitCode}});if(error)throw new Error("Session invalidation failed.");await audit(admin,actor.id,"sessions_invalidated",identity.username);done(parsed.data.workspaceId,`${identity.username} refresh-token sessions were invalidated.`);
}

export async function initializeMandateAction(formData:FormData){
  const parsed=z.object({workspaceId:uuid,name:z.string().trim().min(1).max(100),confirmation:z.literal("INITIALIZE")}).safeParse(Object.fromEntries(formData));if(!parsed.success)throw new Error("Type INITIALIZE to confirm the mandate transition.");await requireWebManager();const supabase=await createClient();const{error}=await supabase.rpc("initialize_new_mandate",{new_name:parsed.data.name});if(error)throw new Error(error.message);done(parsed.data.workspaceId,`${parsed.data.name} is now the active mandate.`);
}
