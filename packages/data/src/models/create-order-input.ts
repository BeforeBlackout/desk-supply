import { Type } from "class-transformer";
import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";

export class CreateOrderLineInput {
  @IsString()
  @MinLength(1)
  productId!: string;

  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreateOrderInput {
  @IsEmail()
  email!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayUnique((line: CreateOrderLineInput) => line.productId)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderLineInput)
  lines!: CreateOrderLineInput[];

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  @MinLength(1, { each: true })
  couponCodes?: string[];
}

export class PayOrderInput {
  @IsIn(["success", "failure"])
  outcome!: "success" | "failure";
}

export class RefundOrderInput {}

export class CustomerQuery {
  @IsEmail()
  email!: string;
}
