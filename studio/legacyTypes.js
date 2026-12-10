/**
 * Document types from the first version of the CMS (April 2026).
 * Kept registered so existing documents stay valid, but hidden from the
 * Studio menu: the import tool copies their content into the page documents,
 * which are now the single place to edit the site.
 */
const loc = (name, title) => ({ name, title, type: 'object', fields: [{ name: 'en', type: 'string' }, { name: 'fr', type: 'string' }] })
const heroPage = (name) => ({
  name,
  type: 'object',
  fields: [loc('title', 'Title'), loc('subtitle', 'Subtitle'), { name: 'backgroundImage', type: 'image' }],
})

export const legacyTypes = [
  { name: 'hero', title: 'Ancien : bannières', type: 'document', fields: ['home', 'services', 'contact', 'news'].map(heroPage) },
  {
    name: 'brochure',
    title: 'Ancien : brochure',
    type: 'document',
    fields: [loc('title', 'Title'), loc('description', 'Description'), loc('buttonText', 'Button'), { name: 'fileUrl', type: 'url' }, { name: 'pdfFile', type: 'file' }],
  },
  {
    name: 'service',
    title: 'Ancien : service',
    type: 'document',
    fields: [
      { name: 'slug', type: 'string' }, { name: 'order', type: 'number' },
      loc('title', 'Title'), loc('subtitle', 'Subtitle'), loc('description', 'Description'), loc('longDescription', 'Long description'),
      { name: 'image', type: 'image' },
    ],
  },
  {
    name: 'companyInfo',
    title: 'Ancien : coordonnées',
    type: 'document',
    fields: [
      ...['montreal', 'paris'].map((n) => ({ name: n, type: 'object', fields: [{ name: 'address', type: 'string' }, { name: 'phone', type: 'string' }, { name: 'email', type: 'string' }] })),
      { name: 'linkedin', type: 'url' }, { name: 'generalEmail', type: 'string' },
    ],
  },
  { name: 'partner', title: 'Ancien : partenaire', type: 'document', fields: [{ name: 'name', type: 'string' }, { name: 'order', type: 'number' }, { name: 'logo', type: 'image' }] },
  {
    name: 'certification',
    title: 'Ancien : certification',
    type: 'document',
    fields: [loc('name', 'Name'), { name: 'issuer', type: 'string' }, { name: 'order', type: 'number' }, { name: 'image', type: 'image' }],
  },
  { name: 'interfaceImage', title: 'Ancien : image de galerie', type: 'document', fields: [loc('caption', 'Caption'), { name: 'order', type: 'number' }, { name: 'image', type: 'image' }] },
]

export const legacyTypeNames = new Set(legacyTypes.map((t) => t.name))
