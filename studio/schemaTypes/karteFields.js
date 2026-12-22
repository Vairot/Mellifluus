import {defineField} from 'sanity'

// Felder, die die Küchenchef-Seite (chef.html) füllt. Mit Name und Preis ist der Artikel auch am Tisch bestellbar.
export const karteFields = [
  defineField({name: 'name', title: 'Name', type: 'string', validation: (Rule) => Rule.max(60)}),
  defineField({name: 'description', title: 'Kurzer Text', type: 'string', validation: (Rule) => Rule.max(160)}),
  defineField({name: 'price', title: 'Preis in Cent', type: 'number', description: '4,50 € = 450', validation: (Rule) => Rule.integer().positive()}),
  defineField({
    name: 'allergens',
    title: 'Allergene',
    type: 'array',
    of: [{type: 'string'}],
    description: 'Am besten auf der Küchenchef-Seite ankreuzen. Leer = „Bitte fragen Sie unser Personal“.',
  }),
  defineField({name: 'original', title: 'Originalfoto', type: 'image'}),
]
