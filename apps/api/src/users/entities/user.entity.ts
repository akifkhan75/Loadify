import { Exclude, Expose } from 'class-transformer';

/**
 * Safe account projection for API responses.
 * Password/hash fields are always excluded.
 */
export class UserEntity {
  @Expose()
  id!: string;

  @Expose()
  mobile!: string;

  @Expose()
  role!: string;

  @Expose()
  firstName?: string | null;

  @Expose()
  lastName?: string | null;

  @Expose()
  mobileVerified?: boolean;

  @Expose()
  mfaEnabled?: boolean;

  @Exclude()
  password?: string | null;

  @Exclude()
  mfaSecret?: string | null;

  constructor(partial: Partial<UserEntity>) {
    Object.assign(this, partial);
  }
}
