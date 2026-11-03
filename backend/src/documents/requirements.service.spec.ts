import { BadRequestException } from '@nestjs/common';
import { RequirementsService } from './requirements.service';

describe('RequirementsService', () => {
  const service = new RequirementsService();

  it('requires ID for a consultation', () => {
    expect(service.getRequired('consultation')).toEqual(['ID']);
  });
  it('requires ID and referral for a machine booking', () => {
    expect(service.getRequired('machine')).toEqual(['ID', 'REFERRAL']);
    expect(service.getMissing('machine', ['ID'])).toEqual(['REFERRAL']);
    expect(service.getMissing('machine', ['ID', 'REFERRAL'])).toEqual([]);
  });
  it('rejects unknown types instead of falling back to a weaker checklist', () => {
    expect(() => service.getRequired('unknown')).toThrow(BadRequestException);
    expect(() => service.getRequired('constructor')).toThrow(BadRequestException);
  });
  it('does not allow a caller to mutate the shared checklist', () => {
    service.getRequired('consultation').push('REFERRAL');
    expect(service.getRequired('consultation')).toEqual(['ID']);
  });
});
