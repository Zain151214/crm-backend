import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class ListActivityLogsDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  entityType?: string;

  @IsOptional()
  @IsIn(['created', 'updated', 'deleted', 'restored', 'note_added', 'assigned'])
  action?:
    | 'created'
    | 'updated'
    | 'deleted'
    | 'restored'
    | 'note_added'
    | 'assigned';
}
