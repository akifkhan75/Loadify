import { IsString, MaxLength } from 'class-validator';

export class SendMessageDto {
  // Emptiness/length are re-checked in the service after trimming.
  @IsString() @MaxLength(2000) text!: string;
}
