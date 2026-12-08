import { BadRequestException, Injectable } from '@nestjs/common';
import type { DocType } from './dto/upload-document.dto';

const REQUIREMENTS: Record<string, DocType[]> = {
  consultation: ['ID'],
  machine: ['ID', 'REFERRAL'],
};

@Injectable()
export class RequirementsService {

  getRequired(bookingType: string): DocType[] {
    const required = Object.hasOwn(REQUIREMENTS, bookingType)
      ? REQUIREMENTS[bookingType]
      : undefined;
    if (!required) throw new BadRequestException('Unsupported booking type');
    return [...required];
  }

  getMissing(bookingType: string, uploadedDocTypes: string[]): DocType[] {
    const required = this.getRequired(bookingType);
    return required.filter((t) => !uploadedDocTypes.includes(t));
  }
}
