import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthorizedOfficer, getAuthorizedWorkspace } from "@/lib/auth/authorization";
import { createClient } from "@/lib/supabase/server";
import { mapDocumentVersion } from "@/modules/documents/data";

const uuid=z.string().uuid();
export async function GET(request:Request,{params}:{params:Promise<{documentId:string}>}){
  const officer=await getAuthorizedOfficer();const{documentId}=await params;const workspaceId=new URL(request.url).searchParams.get("workspaceId");
  if(!officer||!uuid.safeParse(documentId).success||!uuid.safeParse(workspaceId).success)return NextResponse.json({error:"Forbidden"},{status:403});
  if(!await getAuthorizedWorkspace(workspaceId!,officer))return NextResponse.json({error:"Forbidden"},{status:403});
  const supabase=await createClient();
  const{data:document}=await supabase.from("documents").select("id").eq("id",documentId).eq("workspace_id",workspaceId!).maybeSingle();
  if(!document)return NextResponse.json({error:"Not found"},{status:404});
  const{data,error}=await supabase.from("document_versions").select("id,version_number,original_filename,mime_type,size_bytes,created_at,uploaded_by_username").eq("document_id",documentId).eq("status","ready").order("version_number",{ascending:false}).limit(100);
  if(error)return NextResponse.json({error:"Unavailable"},{status:503});
  return NextResponse.json({versions:(data??[]).map(mapDocumentVersion)});
}
