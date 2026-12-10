import { IsIn, IsOptional, IsString, Matches, MaxLength } from "class-validator";

export class OrdersQuery {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(["all", "30d", "6m"])
  range?: "all" | "30d" | "6m";

  @IsOptional()
  @IsString()
  @MaxLength(512)
  @Matches(/^[A-Za-z0-9_-]+$/)
  cursor?: string;
}
