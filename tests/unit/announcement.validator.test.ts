import { describe, it, expect } from 'vitest';
import {
  createAnnouncementSchema,
  updateAnnouncementSchema,
} from '../../src/validators/announcements.validator.ts';

describe('createAnnouncementSchema', () => {
  it('приймає валідні дані і перетворює price з рядка на число', () => {
    const result = createAnnouncementSchema.safeParse({
      title: 'Продам велосипед',
      description: 'Trek у відмінному стані',
      price: '8500', 
      category: 'sale',
    });

    expect(result.success).toBe(true);
    expect(result.data?.price).toBe(8500);
  });

  it('відхиляє короткий title, від’ємну ціну і невідому категорію', () => {
    const result = createAnnouncementSchema.safeParse({
      title: 'Ой',
      description: 'Достатньо довгий опис',
      price: -5,
      category: 'cars',
    });

    expect(result.success).toBe(false);
    const fields = result.error?.issues.map((issue) => issue.path[0]);
    expect(fields).toEqual(expect.arrayContaining(['title', 'price', 'category']));
  });
});

describe('updateAnnouncementSchema', () => {
  it('приймає часткове оновлення і відкидає userId з тіла', () => {
    const result = updateAnnouncementSchema.safeParse({ price: 6500, userId: 999 });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({ price: 6500 });
  });
});
