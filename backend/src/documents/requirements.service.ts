import { BadRequestException, Injectable } from '@nestjs/common';
import type { DocType } from './dto/upload-document.dto';

// Server-decided rules — client cannot influence these
const REQUIREMENTS: Record<string, DocType[]> = {
  consultation: ['ID'],
  machine: ['ID', 'REFERRAL'],
};

@Injectable()
export class RequirementsService {
  /**
   * Returns the list of required document types for a given booking type.
   * Unknown types are rejected rather than silently weakening the checklist.
   */
  getRequired(bookingType: string): DocType[] {
    const required = Object.hasOwn(REQUIREMENTS, bookingType)
      ? REQUIREMENTS[bookingType]
      : undefined;
    if (!required) throw new BadRequestException('Unsupported booking type');
    return [...required];
  }

  /**
   * Checks whether all required docs are present among the uploaded ones.
   * Returns the list of missing doc types (empty = all satisfied).
   */
  getMissing(bookingType: string, uploadedDocTypes: string[]): DocType[] {
    const required = this.getRequired(bookingType);
    return required.filter((t) => !uploadedDocTypes.includes(t));
  }
}
