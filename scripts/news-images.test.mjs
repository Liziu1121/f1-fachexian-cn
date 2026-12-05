import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageCaptions, newsImages } from './news-images.mjs';

const source = 'https://www.formula1.com/en/latest/article/abu-dhabi-practice';
const sky = 'https://www.skysports.com/f1/news/13619172/cadillac-ownership';
const people = {
  TWO: { en: 'Toto Wolff', zh: '沃尔夫', surname: 'wolff', role: 'team-principal' },
  FVE: { en: 'Frederik Vesti', zh: '维斯蒂', surname: 'vesti', team: 'mercedes' },
  LEC: { en: 'Charles Leclerc', zh: '勒克莱尔', surname: 'leclerc', team: 'ferrari' },
};
const trackPhoto = id => 'https://media.formula1.com/image/upload/v1740000001/trackside-images/2026/Abu_Dhabi/' + id + '.webp';
const caption = name => 'ABU DHABI, UNITED ARAB EMIRATES - DECEMBER 04: ' + name;

test('accepts on-location team principals and identifies a car from its official caption', () => {
  const images = imageCaptions('<h1>News</h1>' +
    `<img src="${trackPhoto(1)}" alt="${caption('Toto Wolff, Executive Director of Mercedes AMG')}">` +
    `<img src="${trackPhoto(2)}" alt="${caption('Frederik Vesti of Denmark driving the (72) Mercedes')}">`, source, people);
  assert.deepEqual(images.map(photo => photo.people), [['TWO'], ['FVE']]);
  assert.equal(images[0].car, undefined);
  assert.equal(images[1].car, true);
  assert.equal(images[1].team, 'mercedes');
});

test('requires the Sky Sports article image caption to agree with the named asset', () => {
  const url = 'https://e0.365dm.com/26/12/1600x900/skysports-toto-wolff-mercedes_7422444.jpg';
  const markup = caption => `<h1>News</h1><img\nclass="sdc-article-image__item" src="${url}" alt="${caption}">`;
  assert.deepEqual(imageCaptions(markup('Toto Wolff in Abu Dhabi'), sky, people)[0].people, ['TWO']);
  assert.deepEqual(imageCaptions(markup('Charles Leclerc in Abu Dhabi'), sky, people), []);
});

test('uses a confirmed car for a team story and keeps named driver stories matched', () => {
  const makeRow = (id, title, subjects, topicKey) =>
    [id, '2026-12-05T06:00:00Z', title, '', '原创报道', '', {}, { round: 'abu-dhabi', subjects, onSite: true, topicKey }];
  const stories = [
    makeRow('team', 'Mercedes runs its prototype', [], '2026:abu-dhabi:prototype-rear-wing-mercedes'),
    makeRow('person', 'Leclerc gives feedback', ['LEC']),
  ];
  const images = [
    { key: 'fve', people: ['FVE'], team: 'mercedes', car: true, round: 'abu-dhabi', url: trackPhoto(2), text: 'practice', source },
    { key: 'other', people: ['LEC'], team: 'ferrari', car: true, round: 'abu-dhabi', url: trackPhoto(3), text: 'practice', source },
  ];
  const notes = { team: { references: [{ url: source }] }, person: { references: [{ url: source }] } };
  const [team, person] = newsImages(stories, notes, { 'abu-dhabi': {} }, { people, circuits: {} }, images);
  assert.equal(team[5], trackPhoto(2));
  assert.equal(team[7].photoDriver, 'FVE');
  assert.equal(team[7].photoTeam, 'mercedes');
  assert.deepEqual(team[7].photoPeople, []);
  assert.equal(person[5], trackPhoto(3));
  assert.deepEqual(person[7].photoPeople, ['LEC']);
  assert.equal(newsImages([stories[0]], notes, {}, { people, circuits: {} }, images.slice(1))[0][5], '');
});
