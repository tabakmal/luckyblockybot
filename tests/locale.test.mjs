import test from 'node:test';
import assert from 'node:assert/strict';
import {language,translate,botCopy,commandsFor,welcomes,legal,languages} from '../locale.mjs';
test('language selection and localized bot content',()=>{
  assert.equal(language('de-DE'),'de');
  assert.equal(language('fr_CA'),'fr');
  assert.equal(language('ru'),'ru');
  assert.equal(welcomes.length,12);
  for (const lang of languages) {
    assert.ok(botCopy[lang].description);
    assert.ok(commandsFor(lang).some(c=>c.command==='language'));
    assert.ok(welcomes.every(w=>w[lang].length>40));
    for (const type of ['offer','privacy']) {
      assert.ok(legal[lang][type].includes('{{OPERATOR}}'));
      assert.ok(legal[lang][type].includes('{{VERSION}}'));
    }
    assert.ok(translate('На рассмотрении',lang));
  }
  assert.equal(translate('На рассмотрении','ru'),'Заявка принята');
});
