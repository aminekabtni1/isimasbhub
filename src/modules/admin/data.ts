import "server-only";

import { officerIdentities, type OfficerRole, type OfficerUsername } from "@/lib/auth/officer-identities";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ManagedOfficer={username:OfficerUsername;label:string;email:string;role:OfficerRole;unitCode:string;provisioned:boolean;active:boolean;authAvailable:boolean};
export type AdminAuditEntry={id:string;action:string;targetUsername:string|null;details:Record<string,unknown>;createdAt:string};

export async function getAdministrationData(){
  const supabase=await createClient();
  const [{data:mandates,error:mandateError},{data:auditRows}]=await Promise.all([
    supabase.from("mandates").select("id,name,status,created_at").order("created_at",{ascending:false}),
    supabase.from("admin_audit_log").select("id,action,target_username,details,created_at").order("created_at",{ascending:false}).limit(50),
  ]);
  let authAvailable=false;let storageAvailable=false;let officerRows:Array<{id:string;username:string;is_active:boolean}>=[];let authUsers:Array<{id:string;banned_until?:string|null}>=[];
  try{
    const admin=createAdminClient();
    const [accounts,users,buckets]=await Promise.all([
      admin.from("officer_accounts").select("id,username,is_active"),
      admin.auth.admin.listUsers({page:1,perPage:1000}),
      admin.storage.listBuckets(),
    ]);
    officerRows=accounts.data??[];authUsers=users.data.users;authAvailable=!users.error;storageAvailable=!buckets.error&&buckets.data.some(bucket=>bucket.id==="documents"&&!bucket.public);
  }catch{authAvailable=false;storageAvailable=false;}
  const accountByUsername=new Map(officerRows.map(account=>[account.username,account]));
  const authById=new Map(authUsers.map(user=>[user.id,user]));
  const officers=(Object.entries(officerIdentities) as Array<[OfficerUsername,(typeof officerIdentities)[OfficerUsername]]>).map(([username,identity]):ManagedOfficer=>{
    const account=accountByUsername.get(username);const authUser=account?authById.get(account.id):undefined;const banned=authUser?.banned_until?new Date(authUser.banned_until).getTime()>Date.now():false;
    return{username,label:identity.label,email:identity.email,role:identity.role,unitCode:identity.unitCode,provisioned:!!account&&!!authUser,active:!!account?.is_active&&!!authUser&&!banned,authAvailable:!!authUser};
  });
  return{
    officers,
    mandates:mandates??[],
    audit:(auditRows??[]).map((row):AdminAuditEntry=>({id:row.id,action:row.action,targetUsername:row.target_username,details:(row.details??{}) as Record<string,unknown>,createdAt:row.created_at})),
    status:{database:!mandateError,auth:authAvailable,storage:storageAvailable,provisioned:officers.filter(item=>item.provisioned).length,unprovisioned:officers.filter(item=>!item.provisioned).length,currentMandate:(mandates??[]).find(item=>item.status==="active")?.name??"Unavailable"},
  };
}
