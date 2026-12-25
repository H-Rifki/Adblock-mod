'use strict';
'require baseclass';

return baseclass.extend({
	page(title, children) {
		const theme = String(L.media() || '').split('/').filter(Boolean).pop() || '';
		const page = E('section', { class: 'hab', 'data-theme': theme });
		page.append(E('link', { rel: 'stylesheet', href: L.resource('hornet-adblock/design.css') + '?v=444' }),
			E('header', { class: 'hab-heading' }, [E('h2', {}, title)]), ...children);
		return page;
	},

	button(label, action, primary) {
		return E('button', { type: 'button', class: 'btn hab-btn' + (primary ? ' hab-primary' : ''), click: action }, label);
	},

	hero(children) {
		return E('section', { class: 'hab-hero' }, children);
	},

	metric(label, value) {
		return E('div', { class: 'hab-metric' }, [E('span', {}, label), E('strong', {}, value ?? '—')]);
	},

	isDomain(domain) {
		return domain.length <= 253 && /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain) &&
			/[a-z]/.test(domain.split('.').pop());
	}
});
