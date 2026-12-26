import {defineField, defineType} from 'sanity'
import {karteFields} from './karteFields'

export default defineType({
  name: 'dessert',
  title: 'Dessert',
  type: 'document',
  description: 'Wird normalerweise auf der Küchenchef-Seite (chef.html) angelegt.',
  fields: [
    defineField({name: 'poster', title: 'Foto', type: 'image', validation: (Rule) => Rule.required()}),
    ...karteFields,
    defineField({name: 'altText', title: 'Bildbeschreibung', type: 'string'}),
    defineField({name: 'startDate', title: 'Auf der Karte ab', type: 'date'}),
    defineField({name: 'endDate', title: 'Auf der Karte bis', type: 'date'}),
  ],
  preview: {select: {title: 'name', subtitle: 'endDate', media: 'poster'}},
})
