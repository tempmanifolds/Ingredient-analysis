import Ajv from 'ajv';
import ingredientsSchema from '../data/ingredients.schema.json' with { type: 'json' };
import sourcesSchema from '../data/sources.schema.json' with { type: 'json' };

const ajv = new Ajv({ allErrors: true });
ajv.addFormat('date', (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value);
ajv.addFormat('uri', (value) => URL.canParse(value));
const checks = [ajv.compile(ingredientsSchema), ajv.compile(sourcesSchema)];

export function validateSchemas(data, sourceData) {
  return [data, sourceData].flatMap((value, index) => {
    const check = checks[index];
    if (check(value)) return [];
    const file = index === 0 ? 'ingredients.json' : 'sources.json';
    return check.errors.map((e) => file + e.instancePath + ' ' + e.message + ' ' + JSON.stringify(e.params));
  });
}
