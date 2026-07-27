import puppeteer from 'puppeteer';
import path from 'path';

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('pageerror', err => console.log('PAGE ERROR:', err.message));
  
  const fileUrl = 'file://' + path.resolve('chrome-extension/side-panel/panel.html');
  console.log("Navigating to:", fileUrl);
  await page.goto(fileUrl);
  
  await new Promise(r => setTimeout(r, 2000));
  
  const status = await page.evaluate(() => {
    return document.getElementById('status-text')?.textContent;
  });
  console.log("Status text:", status);
  
  const isCIHidden = await page.evaluate(() => {
    return document.getElementById('company-intelligence-section')?.classList.contains('hidden');
  });
  console.log("CI hidden?", isCIHidden);
  
  await browser.close();
})();
