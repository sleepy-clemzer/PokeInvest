import { test } from 'node:test';
import assert from 'node:assert/strict';
import { enName, translateJa } from './jpname.js';

test('nom anglais du produit TCGplayer', () => {
  assert.equal(enName('Lugia - 142/103'), 'Lugia');
  assert.equal(enName('Pikachu - 001/103 (Master Ball)'), 'Pikachu (Master Ball)');
  assert.equal(enName("Maxie's Hot-Bloodedness - 076/078"), "Maxie's Hot-Bloodedness");
});

test('noms de Pokémon traduits, le reste gardé', () => {
  assert.equal(translateJa('Charizard ex', 'fr'), 'Dracaufeu ex');
  assert.equal(translateJa('Mega Lucario ex', 'fr'), 'Méga-Lucario ex');
  assert.equal(translateJa("Team Rocket's Mewtwo ex", 'fr'), "Team Rocket's Mewtwo ex");
  assert.equal(translateJa('Bulbasaur', 'es'), 'Bulbasaur');
  assert.equal(translateJa('Squirtle', 'fr'), 'Carapuce');
  assert.equal(translateJa('Lugia', 'en'), 'Lugia');
});
