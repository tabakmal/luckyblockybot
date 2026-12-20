import test from 'node:test';
import assert from 'node:assert/strict';
import {navigation,languageKeyboard,welcomeImage,welcomeCaption,escapeHtml,welcomeForm} from '../bot-ui.mjs';

test('localized covers are valid JPEGs and navigation opens the mini app',()=>{
  for (const lang of ['en','de','fr']) {
    const image=welcomeImage(lang);
    assert.equal(image.subarray(0,2).toString('hex'),'ffd8');
    const keyboard=navigation(lang,'https://example.org').inline_keyboard;
    assert.equal(keyboard[0][0].web_app.url,'https://example.org');
    assert.equal(keyboard[1][0].callback_data,'manager');
    assert.equal(languageKeyboard(lang).inline_keyboard[0].length,3);
    const form=welcomeForm(123,lang,'Hello <world>','https://example.org');
    assert.equal(form.get('parse_mode'),'HTML');
    assert.match(form.get('caption'),/Hello &lt;world&gt;/);
    assert.ok(form.get('photo').size>1000);
  }
});
test('HTML text is escaped',()=>assert.equal(escapeHtml('<&"'), '&lt;&amp;&quot;'));
