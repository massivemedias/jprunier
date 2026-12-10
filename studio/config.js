import { defineConfig } from 'sanity'
import { structureTool } from 'sanity/structure'
import { frFRLocale } from '@sanity/locale-fr-fr'
import { Home as HomeIcon, Briefcase as CaseIcon, Mail as EnvelopeIcon, Newspaper as BulbOutlineIcon, Pencil as EditIcon, Rocket as RocketIcon, Type as TextIcon } from 'lucide-react'

import { PROJECT_ID, DATASET, PAGE_DOCS, UI_DOC } from '../src/cms/model.js'
import { schemaTypes, singletonTypes } from './schema.js'
import { legacyTypeNames } from './legacyTypes.js'
import { ImportTool } from './ImportTool.jsx'
import { makePagePreview } from './PagePreview.jsx'

const ICONS = { pageAccueil: HomeIcon, pageServices: CaseIcon, pageContact: EnvelopeIcon, pageNouvelles: BulbOutlineIcon }
const SINGLETON_ACTIONS = new Set(['publish', 'discardChanges', 'restore'])

const singleton = (S, doc, icon) =>
  S.listItem()
    .title(doc.title)
    .id(doc.id)
    .icon(icon)
    .child(
      S.document()
        .schemaType(doc.id)
        .documentId(doc.id)
        .title(doc.title)
        .views([
          S.view.form().title('Modifier').icon(EditIcon),
          S.view.component(makePagePreview(doc.url)).title('Voir la page'),
        ]),
    )

export function createConfig(basePath = '/') {
  return defineConfig({
    name: 'jprunier',
    title: 'JPrunier - Édition du site',
    projectId: PROJECT_ID,
    dataset: DATASET,
    basePath,
    plugins: [
      structureTool({
        title: 'Contenu',
        structure: (S) =>
          S.list()
            .title('Pages du site')
            .items([
              ...PAGE_DOCS.map((d) => singleton(S, d, ICONS[d.id])),
              S.divider(),
              singleton(S, UI_DOC, TextIcon),
            ]),
      }),
      frFRLocale(),
    ],
    tools: (prev) => [
      ...prev,
      { name: 'mise-en-route', title: 'Mise en route', icon: RocketIcon, component: ImportTool },
    ],
    schema: {
      types: schemaTypes,
      // No "create new" for pages (one document per page) nor for the old types
      templates: (templates) =>
        templates.filter(({ schemaType }) => !singletonTypes.has(schemaType) && !legacyTypeNames.has(schemaType)),
    },
    document: {
      actions: (input, context) =>
        singletonTypes.has(context.schemaType) ? input.filter(({ action }) => action && SINGLETON_ACTIONS.has(action)) : input,
      newDocumentOptions: (prev) =>
        prev.filter((item) => !singletonTypes.has(item.templateId) && !legacyTypeNames.has(item.templateId)),
    },
  })
}
