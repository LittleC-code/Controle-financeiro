import { IsArray, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CreateTransactionDto } from '../../transactions/dto/transaction.dto';

export class ImportJsonDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateTransactionDto)
  transactions: CreateTransactionDto[];
}

export class ImportCsvDto {
  @IsString()
  @MaxLength(10_000_000)
  csv: string;

  @IsOptional()
  @IsString()
  delimiter?: string;
}
