import { IsEnum, IsString, IsInt, Min, IsUUID, IsOptional } from "class-validator";
import { ResourceType, ResourceStatus } from "@prisma/client";
export class CreateResourceDto {
    @IsUUID()
    clinicId!: string;

    @IsEnum(ResourceType)
    type!: ResourceType;

    @IsString()
    name!: string;

    @IsInt()
    @Min(1)
    avgServiceMin!: number;

    @IsOptional()
    @IsEnum(ResourceStatus)
    status?: ResourceStatus;
}