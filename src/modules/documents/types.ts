export type DocumentCategory={id:string;name:string;isHandover:boolean;isEventFunding:boolean;fundingEventId:string|null;fundingEventName:string|null};
export type DocumentVersion={id:string;versionNumber:number;originalFilename:string;mimeType:string;sizeBytes:number;createdAt:string;storagePath:string;uploadedByUsername:string};
export type ArchiveDocument={id:string;name:string;categoryId:string;createdAt:string;deletedAt:string|null;updatedAt:string;currentVersion:DocumentVersion|null;versions:DocumentVersion[]};
export type FundingEventOption={id:string;name:string;eventDate:string};

