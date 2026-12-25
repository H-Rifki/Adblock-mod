'use strict';
'require view';
'require rpc';
'require hornet-adblock.design as design';

const getState = rpc.declare({ object: 'hornet.adblock', method: 'get', expect: { '': {} }, reject: true });
const setState = rpc.declare({
	object: 'hornet.adblock', method: 'set', params: ['id', 'enabled'], expect: { '': {} }, reject: true
});

const groups = [
	['browser', _('Browser'), '◎'], ['stream', _('Stream'), '▶'],
	['gaming', _('Gamers'), '◆'], ['shop', _('Shop'), '▣'],
	['social', _('Social & Chat'), '◉'], ['ai', _('AI'), '✦'],
	['cloud', _('Cloud'), '☁'], ['other', _('Other'), '⋯']
];
const errors = {
	busy: _('Adblock is updating. Try again when it finishes.'),
	service_disabled: _('Enable the Adblock service in System → Startup first.'),
	storage: _('Could not write the selection.'),
	config: _('Could not enable Adblock.'),
	reload: _('Adblock could not reload. The change was rolled back.'),
	invalid: _('This service is not valid.'),
	invalid_domain: _('Enter a valid domain such as example.com.')
};

return view.extend({
	load() { return getState(); },

	render(initial) {
		if (!Array.isArray(initial.services) || !initial.services.length)
			throw new Error(_('Could not load the service list.'));

		let state = initial;
		let busy = false;
		let category = 'stream';
		const canWrite = L.hasViewPermission();
		const feedback = E('p', { class: 'hab-status', role: 'status', 'aria-live': 'polite' });
		const search = E('input', { type: 'search', class: 'hab-search cbi-input-text',
			placeholder: _('Search services'), 'aria-label': _('Search services') });
		const list = E('div', { class: 'hab-list' });
		const heading = E('h3');
		const ads = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
		const presets = {
			basic: [_('Basic'), '1000', _('Common advertising domains.')],
			balanced: [_('Balanced'), '1110', _('Common ads, mobile ad networks and trackers.')],
			strict: [_('Strict'), '1111', _('All bundled ad domains. Some sites or apps may stop working.')]
		};
		const levels = Object.keys(presets);
		let active = levels.includes(state.level) ? state.level : 'balanced';
		let current = active;
		const drafts = {};
		const saved = {};
		levels.forEach(key => {
			saved[key] = drafts[key] = /^[01]{4}$/.test(state[key]) ? state[key] : presets[key][1];
		});
		const summary = E('summary');
		const description = E('p');
		const status = E('p', { role: 'status' });
		const labels = [_('Website ads'), _('Mobile ad networks'), _('Ad trackers'), _('Extra ad domains')];
		const switches = labels.map((label, index) => {
			const input = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
			input.addEventListener('change', () => {
				const bits = drafts[current].split('');
				bits[index] = input.checked ? '1' : '0';
				drafts[current] = bits.join('');
				refreshProfiles();
			});
			return input;
		});
		const tabs = levels.map(key => design.button(presets[key][0], () => {
			current = key;
			refreshProfiles();
		}));
		const reset = design.button(_('Reset'), () => {
			drafts[current] = presets[current][1];
			refreshProfiles();
		});
		const save = design.button(_('Save changes'), async () => {
			const key = current;
			const mask = drafts[key];
			if (await change('profile:' + key + ':' + mask, true)) {
				active = key;
				saved[key] = mask;
				refreshProfiles();
			}
		}, true);
		const panel = E('div', { class: 'hab-levels' }, [
			E('strong', {}, _('Blocking level')),
			E('div', { class: 'hab-options' }, tabs), description,
			E('details', {}, [summary, ...switches.map((input, i) =>
				E('label', { class: 'hab-row' }, [labels[i], input]))]),
			E('div', { class: 'hab-actions' }, [reset, save]), status
		]);
		function refreshProfiles() {
			panel.hidden = !state.ads_enabled;
			const disabled = busy || !canWrite;
			tabs.forEach((tab, i) => {
				tab.disabled = busy;
				tab.setAttribute('aria-pressed', String(levels[i] === current));
				tab.classList.toggle('hab-primary', levels[i] === current);
			});
			switches.forEach((input, i) => {
				input.disabled = disabled;
				input.checked = drafts[current][i] === '1';
			});
			summary.textContent = _('Edit') + ' ' + presets[current][0];
			description.textContent = drafts[current] === presets[current][1] ? presets[current][2] :
				labels.filter((label, i) => drafts[current][i] === '1').join(', ') || _('No bundled groups selected.');
			const pending = current !== active || drafts[current] !== saved[current];
			status.textContent = _('Active') + ': ' + presets[active][0] + (pending ? ' · ' + _('Unsaved changes') : '');
			reset.disabled = disabled;
			save.disabled = disabled || !pending;
		}
		const groupBtn = design.button(_('Block category'), () => change(category, true), true);
		const clearBtn = design.button(_('Unblock category'), () => change(category, false));
		const manualRows = E('div', { class: 'hab-list' });
		const manual = E('input', { class: 'hab-search cbi-input-text', required: true,
			placeholder: 'example.com', 'aria-label': _('Domain'), maxlength: 253 });
		const add = E('button', { type: 'submit', class: 'btn hab-btn hab-primary' }, _('Add domain'));
		const categories = groups.map(([id, label, icon]) => [
			id, E('button', { type: 'button', class: 'hab-category', 'aria-pressed': 'false',
				click: () => { category = id; search.value = ''; update(); } }, [
				E('span', { class: 'hab-category-icon', 'aria-hidden': 'true' }, icon), label
			])
		]);

		const rows = new Map(initial.services.map(service => {
			const input = E('input', { type: 'checkbox', role: 'switch', class: 'hab-switch' });
			const icon = E('span', { class: 'hab-icon', 'aria-hidden': 'true' });
			if (service.icon && /^[a-z0-9_]+$/.test(service.id))
				icon.style.maskImage = 'url(/luci-static/hornetwrt/service-icons/' + service.id + '.svg)';
			const name = [service.name];
			if (service.id === 'youtube')
				name.push(E('small', {}, _('Block access to YouTube')));
			input.addEventListener('change', () => change(service.id, input.checked));
			return [service.id, { input, row: E('label', { class: 'hab-row' }, [
				icon, E('span', { class: 'hab-name' }, name), input
			]) }];
		}));
		const ordered = initial.services.slice().sort((a, b) => a.name.localeCompare(b.name));
		const empty = E('p', {}, _('No matching services.'));

		function update() {
			const disabled = busy || !canWrite;
			const byId = new Map(state.services.map(service => [service.id, service]));
			const q = search.value.trim().toLowerCase();
			const selected = ordered.filter(service => service.category === category);
			const visible = q ? ordered.filter(service => service.name.toLowerCase().includes(q)) : selected;
			categories.forEach(([id, button]) => button.setAttribute('aria-pressed', String(!q && id === category)));
			heading.textContent = q ? _('Search results') : groups.find(group => group[0] === category)[1];
			groupBtn.hidden = clearBtn.hidden = Boolean(q);
			groupBtn.disabled = disabled || !selected.some(service => !byId.get(service.id)?.enabled);
			clearBtn.disabled = disabled || !selected.some(service => byId.get(service.id)?.enabled);
			ads.checked = Boolean(state.ads_enabled);
			refreshProfiles();
			ads.disabled = manual.disabled = add.disabled = disabled;
			rows.forEach((item, id) => {
				item.input.checked = Boolean(byId.get(id)?.enabled);
				item.input.disabled = disabled;
			});
			const entries = visible.map(service => rows.get(service.id).row);
			if (entries.length !== list.children.length || entries.some((entry, i) => entry !== list.children[i]))
				list.replaceChildren(...(entries.length ? entries : [empty]));
			manualRows.replaceChildren(...(state.manual || []).slice().sort().map(domain => {
				const remove = design.button(_('Remove'), () => change('domain:' + domain, false));
				remove.disabled = disabled;
				return E('div', { class: 'hab-row' }, [E('span', { class: 'hab-name' }, domain), remove]);
			}));
		}

		async function change(id, enabled) {
			if (busy || !canWrite) return false;
			busy = true;
			update();
			feedback.textContent = _('Saving…');
			try {
				const reply = await setState(id, enabled);
				if (!reply.saved) throw new Error(errors[reply.error] || _('Could not save the change.'));
				if (id === 'ads') state.ads_enabled = enabled;
				else if (id.startsWith('domain:')) {
					const set = new Set(state.manual || []);
					if (enabled) set.add(id.slice(7)); else set.delete(id.slice(7));
					state.manual = [...set];
				} else {
					state.services.forEach(service => {
						if (id === service.id || id === service.category) service.enabled = enabled;
					});
				}
				feedback.textContent = _('Saved. Adblock was asked to reload DNS filtering.');
				return true;
			} catch (error) {
				feedback.textContent = error.message;
				return false;
			} finally {
				busy = false;
				update();
			}
		}

		ads.addEventListener('change', () => change('ads', ads.checked));
		search.addEventListener('input', update);
		const form = E('form', { class: 'hab-actions' }, [manual, add]);
		form.addEventListener('submit', async event => {
			event.preventDefault();
			const domain = manual.value.trim().toLowerCase().replace(/\.$/, '');
			if (!design.isDomain(domain)) {
				feedback.textContent = errors.invalid_domain;
				return;
			}
			if (await change('domain:' + domain, true)) manual.value = '';
		});
		update();
		return design.page(_('Blocked Services'), [
			design.hero([E('div', {}, [E('h3', {}, _('Ads')), E('p', {}, _('Block advertising domains on websites and apps.')),
				E('p', {}, _('YouTube video ads may still appear. Other enabled feeds can also block ads.'))]),
				E('label', { class: 'hab-switch-label' }, [ads, _('Block ads')]), panel]),
			feedback, E('p', {}, _('The first enabled rule also starts Adblock with its configured feeds.')),
			E('div', { class: 'hab-actions' }, [search]),
			E('h3', {}, _('Categories')), E('div', { class: 'hab-categories' }, categories.map(pair => pair[1])),
			E('div', { class: 'hab-actions hab-heading' }, [heading, E('div', { class: 'hab-actions' }, [groupBtn, clearBtn])]),
			list, E('details', {}, [E('summary', {}, _('Manual service blocks')), form, manualRows])
		]);
	},
	handleSaveApply: null,
	handleSave: null,
	handleReset: null
});
