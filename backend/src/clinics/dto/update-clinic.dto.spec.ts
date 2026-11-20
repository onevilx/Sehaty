import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateClinicDto } from './update-clinic.dto';

describe('Clinic interface language validation', () => {
  it.each(['en', 'fr', 'ar'])('accepts %s as the default language', (language) => {
    const dto = plainToInstance(UpdateClinicDto, { defaultLanguage: language });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it.each(['es', null])(
    'rejects unsupported default language %s',
    (language) => {
      const dto = plainToInstance(UpdateClinicDto, {
        defaultLanguage: language,
      });
      expect(validateSync(dto)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ property: 'defaultLanguage' }),
        ]),
      );
    },
  );
});
