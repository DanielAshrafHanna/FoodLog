import { expect, test } from '@playwright/test';
import { boot, openA, rows, changeA } from './fixtures/navigation.js';
import { chooseLookup, hasPhoneChoices } from './fixtures/capture-choices.js';

const primaryMaps = 'https://www.google.com/maps?q=30.0,31.2';
const secondaryMaps = 'https://www.google.com/maps?q=30.1,31.3';
const restaurant = {
  id: 'branch-fixture', name: 'Fig and Thyme', location: 'Maadi', cuisine: 'Egyptian',
  maps: primaryMaps, playlists: [], visited: [], ratings: [], dishes: [], photos: []
};

async function bootLocal(page, seed = [restaurant]) {
  await page.addInitScript(() => localStorage.setItem("plate-log-desktop-layout-v1", "split"));
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.addInitScript(seed => {
    if (!localStorage.getItem('plate-log-data-v1')) {
      localStorage.setItem('plate-log-data-v1', JSON.stringify(seed));
    }
  }, seed);
  await page.goto('/');
}

async function observeLocationAdd(button) {
  await button.evaluate(button => {
    button.addEventListener('click', () => {
      const card = document.querySelector('#additionalRestaurantLocations').lastElementChild;
      button.dataset.addFocus = String(card.contains(document.activeElement));
      button.dataset.addMotion = card.getAnimations().map(animation => animation.transitionProperty).join(',');
    }, { once: true });
  });
}

function fieldInsideRestaurantEditor(field) {
  return field.evaluate(field => {
    const { top, bottom } = field.getBoundingClientRect();
    const editor = document.querySelector('#restaurantEditorBody').getBoundingClientRect();
    return top >= editor.top && bottom <= editor.bottom;
  });
}

test('the single add button reveals both fields without focusing an input', async ({ page, isMobile }) => {
  await bootLocal(page);
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });
  await expect(page.locator('.restaurant-location-actions button')).toHaveCount(1);

  await observeLocationAdd(addLocation);
  await (isMobile ? addLocation.tap() : addLocation.click());
  const second = page.getByRole('region', { name: 'Location 2', exact: true });
  const link = second.getByRole('textbox', { name: /Google Maps link/ });
  const area = hasPhoneChoices(page) ? second.getByRole('button', { name: 'Choose area' }) : second.locator('[data-location-input]');
  await expect(addLocation).toHaveAttribute('data-add-focus', 'true');
  await expect(addLocation).toHaveAttribute('data-add-motion', 'opacity');
  await expect(second.locator('summary')).toBeFocused();
  await expect.poll(() => fieldInsideRestaurantEditor(link)).toBe(true);
  await expect.poll(() => fieldInsideRestaurantEditor(area)).toBe(true);

  await link.focus();
  await (isMobile ? addLocation.tap() : addLocation.click());
  await expect(page.getByRole('region', { name: 'Location 3', exact: true }).locator('summary')).toBeFocused();
});

test('keyboard and reduced-motion adds focus the new card without a transition', async ({ page }) => {
  await bootLocal(page);
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });

  await observeLocationAdd(addLocation);
  await addLocation.press('Enter');
  await expect(addLocation).toHaveAttribute('data-add-focus', 'true');
  await expect(addLocation).toHaveAttribute('data-add-motion', '');
  const second = page.getByRole('region', { name: 'Location 2', exact: true });
  await expect(second.locator('summary')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(second.getByRole('textbox', { name: /Google Maps link/ })).toBeFocused();

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await observeLocationAdd(addLocation);
  await addLocation.click();
  await expect(addLocation).toHaveAttribute('data-add-focus', 'true');
  await expect(addLocation).toHaveAttribute('data-add-motion', '');
  await expect(page.getByRole('region', { name: 'Location 3', exact: true }).locator('summary')).toBeFocused();
});

test('the new Maps label and input scroll above the phone keyboard as the visual viewport changes', async ({ page, isMobile }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await bootLocal(page);
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });
  await (isMobile ? addLocation.tap() : addLocation.click());
  const link = page.getByRole('region', { name: 'Location 2', exact: true }).getByRole('textbox');
  await (isMobile ? link.tap() : link.click());
  await expect(link).toBeFocused();

  // The keyboard can resize and offset the visual viewport without changing the layout viewport.
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, 'height', { configurable: true, value: 330 });
    Object.defineProperty(visualViewport, 'offsetTop', { configurable: true, value: 42 });
    visualViewport.dispatchEvent(new Event('resize'));
  });

  const fieldAboveKeyboard = () => link.evaluate(field => {
    const label = field.labels[0].getBoundingClientRect();
    const editor = document.querySelector('#restaurantEditorBody').getBoundingClientRect();
    const top = Math.max(editor.top, visualViewport.offsetTop);
    const bottom = Math.min(editor.bottom, visualViewport.offsetTop + visualViewport.height);
    return label.top >= top && field.getBoundingClientRect().bottom <= bottom - 8;
  });
  await expect.poll(fieldAboveKeyboard).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(visualViewport, 'offsetTop', { value: 0 });
    visualViewport.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(fieldAboveKeyboard).toBe(true);
  await expect(link).toBeFocused();
});

test('add, recover, and save area-only and Maps-only locations with accessible controls', async ({ page }) => {
  await bootLocal(page);
  const addRestaurant = page.getByRole('button', { name: 'Add restaurant', exact: true });
  await addRestaurant.click();
  await page.locator('#nameInput').fill('Olive Room');
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });
  await addLocation.click();
  const second = page.getByRole('region', { name: 'Location 2', exact: true });
  const area = second.locator('[data-location-input]');
  await chooseLookup(page, area, 'Garden City', { create: true });
  await chooseLookup(page, page.locator('#locationSelect'), 'Maadi');
  await addLocation.click();
  await page.getByRole('region', { name: 'Location 3' }).getByRole('textbox').fill(secondaryMaps);
  await page.locator('#closeRestaurantModal').click();
  await addRestaurant.click();
  await expect(area).toHaveValue('Garden City');
  await expect(second).toHaveCSS('transition-duration', '0s');
  await expect(page.getByRole('region', { name: 'Location 3' }).getByRole('textbox')).toHaveValue(secondaryMaps);
  await page.getByRole('button', { name: 'Save restaurant', exact: true }).click();
  await expect(page.locator('#restaurantModal')).toBeHidden();
  await expect(page.locator('#detailPanel')).toContainText('Maadi');
  await page.reload();
  const backAfterReload = page.getByRole('button', { name: 'Back to places' });
  if (await backAfterReload.isVisible()) await backAfterReload.click();
  await page.getByRole('searchbox', { name: 'Search restaurants' }).fill('Garden City');
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  await page.locator('.restaurant-row').click();
  await page.locator('.restaurant-location-chooser summary').click();
  await expect(page.locator('.restaurant-location-list li')).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Open in Maps, Location 3' })).toHaveAttribute('href', secondaryMaps);
  await expect(page.locator('.restaurant-location-list').getByText('Garden City')).toBeVisible();
});

test('adding another location saves several Maps links without areas', async ({ page }) => {
  await bootLocal(page);
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  await page.locator('#nameInput').fill('The Olive House');
  await page.locator('#mapsInput').fill(primaryMaps);
  await page.getByRole('button', { name: 'Add another location', exact: true }).click();
  const extraLink = page.getByRole('region', { name: 'Location 2', exact: true }).getByRole('textbox', { name: /Google Maps link/ });
  await extraLink.fill(secondaryMaps);
  await page.getByRole('button', { name: 'Save restaurant', exact: true }).click();
  await expect(page.locator('#restaurantModal')).toBeHidden();
  await expect(page.locator('#detailPanel')).toContainText('The Olive House');
  await page.reload();
  const backAfterReload2 = page.getByRole('button', { name: 'Back to places' });
  if (await backAfterReload2.isVisible()) await backAfterReload2.click();
  await page.locator('.restaurant-row').filter({ hasText: 'The Olive House' }).click();
  await page.getByText('2 Maps links', { exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open in Maps, Maps link 1' })).toHaveAttribute('href', primaryMaps);
  await expect(page.getByRole('link', { name: 'Open in Maps, Maps link 2' })).toHaveAttribute('href', secondaryMaps);
});

test('an in-flight primary Maps preview keeps the added card visible and focused', async ({ page, isMobile }) => {
  await bootLocal(page);
  let finishResolution;
  const pendingResolution = new Promise(resolve => { finishResolution = resolve; });
  await page.route('**/api/maps/resolve', async route => {
    await pendingResolution;
    await route.fulfill({ json: {
      source: 'google-short-link', placeName: 'Olive Room', latitude: 30, longitude: 31.2, finalUrl: primaryMaps
    } });
  });
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  await page.locator('#mapsInput').fill('https://maps.app.goo.gl/branch-fixture');
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });
  await (isMobile ? addLocation.tap() : addLocation.click());
  const branch = page.getByRole('region', { name: 'Location 2', exact: true });
  const link = branch.getByRole('textbox');
  try {
    await expect(branch.locator('summary')).toBeFocused();
    await expect.poll(() => fieldInsideRestaurantEditor(link)).toBe(true);
  } finally {
    finishResolution();
  }
  await expect(page.locator('#mapsInput')).toHaveValue(primaryMaps);
  await expect(page.locator('#mapsResolvePreview')).toBeHidden();
  await expect(branch.locator('summary')).toBeFocused();
  await expect.poll(() => fieldInsideRestaurantEditor(link)).toBe(true);
});

test('short link resolution is independent and the first location can be removed', async ({ page }) => {
  await bootLocal(page, [{ ...restaurant, additionalLocations: [{ location: 'Zamalek', maps: secondaryMaps }] }]);
  await page.route('**/api/maps/resolve', route => route.fulfill({
    json: { source: 'google-short-link', placeName: 'Heliopolis Fixture', finalUrl: 'https://www.google.com/maps?q=30.2,31.4' }
  }));
  await page.locator('.restaurant-row').click();
  await page.getByRole('button', { name: 'More', exact: true }).click();
  await page.getByRole('button', { name: /^Edit restaurant/ }).filter({ visible: true }).last().click();
  const addLocation = page.getByRole('button', { name: 'Add another location', exact: true });
  await addLocation.click();
  const third = page.getByRole('region', { name: 'Location 3' });
  await third.getByRole('textbox').fill('https://maps.app.goo.gl/branch-fixture');
  await expect(third.getByRole('textbox')).toHaveValue('https://www.google.com/maps?q=30.2,31.4');
  await expect(third.locator('.branch-maps-field .inline-status')).toBeEmpty();
  await expect(page.locator('#mapsInput')).toHaveValue(primaryMaps);
  await page.getByRole('button', { name: 'Remove first location' }).click();
  await expect(page.locator('#locationSelect')).toHaveValue('Zamalek');
  const remaining = page.getByRole('region', { name: 'Location 2', exact: true });
  await expect(remaining.locator('summary')).toHaveText('Maps link 2', { useInnerText: true });
  await page.getByRole('button', { name: 'Remove location 2', exact: true }).click();
  await expect(addLocation).toBeFocused();
  await page.getByRole('button', { name: 'Save restaurant', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Open in Maps', exact: true })).toHaveAttribute('href', secondaryMaps);
  await expect(page.locator('.restaurant-location-chooser')).toHaveCount(0);
});

test('save opens a collapsed branch and explains an invalid link beside its field', async ({ page }) => {
  await bootLocal(page);
  await page.getByRole('button', { name: 'Add restaurant', exact: true }).click();
  await page.locator('#nameInput').fill('Olive Room');
  await page.getByRole('button', { name: 'Add another location', exact: true }).click();
  const branch = page.getByRole('region', { name: 'Location 2', exact: true });
  const url = branch.getByRole('textbox', { name: /Google Maps link/ });
  await url.fill('incomplete link');
  await branch.locator('summary').click();
  await expect(url).toBeHidden();

  const save = page.getByRole('button', { name: 'Save restaurant', exact: true });
  await save.click();
  await expect(url).toBeFocused();
  await expect(url).toHaveAttribute('aria-describedby', /\brestaurantErrorSummary\b/);
  await expect(branch.getByRole('alert')).toContainText('https://');
  await expect(page.locator('#nameInput')).toHaveValue('Olive Room');
  await url.fill(secondaryMaps);
  await expect(url).not.toHaveAttribute('aria-invalid', 'true');
  await expect(url).not.toHaveAttribute('aria-describedby', /\brestaurantErrorSummary\b/);
  await save.click();
  await expect(page.locator('#restaurantModal')).toBeHidden();
  await expect(page.locator('#detailPanel')).toContainText('Olive Room');
});

test('shared branches are read and update the detail, search, and location filter', async ({ page }) => {
  const firstBranch = { location: 'Zamalek', maps: secondaryMaps };
  await boot(page, '/', { fixture: [{ ...rows[0], additional_locations: [firstBranch, { location: 'Garden City', maps: secondaryMaps }] }, rows[1]] });
  await openA(page);
  await page.locator('.restaurant-location-chooser summary').click();
  const gardenCity = page.getByRole('link', { name: 'Open in Maps, Garden City' });
  await expect(gardenCity).toHaveAttribute('href', secondaryMaps);
  await gardenCity.focus();
  await changeA(page, { restaurant_ratings: [{ rater_email: 'fixture@example.test', rater_name: 'Fixture', rating: 4 }] });
  await expect(page.getByRole('button', { name: 'Read restaurant ratings and reviews' })).toContainText('4');
  await expect(gardenCity).toBeFocused();
  await changeA(page, { additional_locations: [firstBranch, { location: 'Heliopolis', maps: secondaryMaps }] });
  await expect(page.getByRole('link', { name: 'Open in Maps, Heliopolis' })).toBeFocused();
  await expect(page.locator('#locationFilter option', { hasText: 'Heliopolis' })).toHaveCount(1);
  if ((await page.viewportSize()).width <= 980) {
    await page.getByRole('button', { name: 'Back to places' }).click();
    await expect(page).not.toHaveURL(/[?&]place=/);
    await expect(page.locator('body')).not.toHaveClass(/mobile-detail-view/);
  }
  await page.locator('#searchInput').fill('Heliopolis');
  await expect(page.locator('.restaurant-row')).toHaveCount(1);
  await expect(page.locator('.restaurant-row')).toHaveAttribute('data-id', 'place-A');
});

test('desktop map shows both pins and the selected area narrows them', async ({ page }) => {
  test.skip((await page.viewportSize()).width <= 980, 'Map is a desktop view.');
  await page.addInitScript(() => {
    const activePins = [];
    window.testPins = activePins;
    const map = {
      setView() { return this; }, fitBounds() {}, invalidateSize() {},
      removeLayer(marker) { activePins.splice(activePins.indexOf(marker), 1); }
    };
    window.L = {
      divIcon: options => options,
      map: () => map,
      tileLayer: () => ({ addTo() {} }),
      latLngBounds: () => ({ pad() {} }),
      marker: (coords) => ({
        coords,
        addTo() { activePins.push(this); return this; },
        setLatLng(next) { this.coords = next; },
        on() {},
        bindPopup() {}
      })
    };
  });
  await bootLocal(page, [{ ...restaurant, additionalLocations: [{ location: 'Zamalek', maps: secondaryMaps }] }]);
  await page.getByRole('button', { name: 'Map', exact: true }).click();
  await expect(page.locator('#mapHint')).toHaveText('2 of 2 locations on map');
  await expect.poll(() => page.evaluate(() => window.testPins.map(pin => pin.coords))).toEqual([[30, 31.2], [30.1, 31.3]]);
  await page.getByRole('button', { name: 'Open filters' }).click();
  await page.locator('#locationFilter').selectOption('Zamalek');
  await expect.poll(() => page.evaluate(() => window.testPins.map(pin => pin.coords))).toEqual([[30.1, 31.3]]);
});
