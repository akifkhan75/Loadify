import { IsString, MaxLength } from 'class-validator';

export class ParseBookingDto {
  // Minimum length is enforced by the service so the client gets the "ambiguous prompt" message.
  @IsString() @MaxLength(2000) prompt!: string;
}
