import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { ArchiveDocument, DocumentCategory, DocumentVersion } from "@/modules/documents/types";

type RawVersion = { id:string; version_number:number; original_filename:string; mime_type:string; size_bytes:number|string; created_at:string; uploaded_by_username:string };
const one = <T,>(value:T|T[]|null) => Array.isArray(value) ? value[0] ?? null : value;

export function mapDocumentVersion(version:RawVersion):DocumentVersion {
  return { id:version.id, versionNumber:version.version_number, originalFilename:version.original_filename, mimeType:version.mime_type, sizeBytes:Number(version.size_bytes), createdAt:version.created_at, uploadedByUsername:version.uploaded_by_username };
}

export async function getDocumentArchive(workspaceId:string, mandateId:string, search:string, categoryId?:string, deleted=false) {
  const supabase=await createClient();
  const categoryQuery=supabase.from("document_categories").select("id,name,is_handover,is_event_funding,funding_event_id,funding_event_name").eq("workspace_id",workspaceId).eq("mandate_id",mandateId).order("is_handover",{ascending:false}).order("name");
  let documentQuery=supabase.from("documents").select("id,name,category_id,created_at,deleted_at,updated_at,current:document_versions!documents_current_version_id_fkey(id,version_number,original_filename,mime_type,size_bytes,created_at,uploaded_by_username)").eq("workspace_id",workspaceId).eq("mandate_id",mandateId).order("updated_at",{ascending:false}).limit(60);
  documentQuery=deleted?documentQuery.not("deleted_at","is",null):documentQuery.is("deleted_at",null);
  if(categoryId)documentQuery=documentQuery.eq("category_id",categoryId);
  if(search)documentQuery=documentQuery.ilike("name",`%${search.replaceAll("%","")}%`);
  const [{data:categories},{data:documents}]=await Promise.all([categoryQuery,documentQuery]);
  return {
    categories:(categories??[]).map((category):DocumentCategory=>({id:category.id,name:category.name,isHandover:category.is_handover,isEventFunding:category.is_event_funding,fundingEventId:category.funding_event_id,fundingEventName:category.funding_event_name})),
    documents:(documents??[]).map((document):ArchiveDocument=>{const current=one(document.current) as RawVersion|null;return{id:document.id,name:document.name,categoryId:document.category_id,createdAt:document.created_at,deletedAt:document.deleted_at,updatedAt:document.updated_at,currentVersion:current?mapDocumentVersion(current):null};}),
  };
}
