'use strict';
'require baseclass';

const words = {
 'Favourites':'Kegemaran',
 'Favourites are temporary in this browser.':'Kegemaran hanya disimpan sementara dalam pelayar ini.',
 'Blocking remote access may disconnect you. Continue?':'Sekatan akses jauh mungkin memutuskan sambungan anda. Teruskan?',
 'Entries':'Entri','Common ads':'Iklan biasa','Ads & trackers':'Iklan & penjejak','All ad groups':'Semua kumpulan iklan','Custom':'Tersuai',
 'Enable Adblock':'Aktifkan Adblock','Section':'Bahagian','Disable Adblock for all devices? Your rules will be kept.':'Matikan Adblock untuk semua peranti? Peraturan anda akan dikekalkan.',
 'Saved. Check status in Overview.':'Disimpan. Semak status dalam Ringkasan.','Check service status in Logs.':'Semak status servis dalam Log.',
 'Use Enable Adblock in Overview to turn DNS filtering on or off.':'Gunakan suis Aktifkan Adblock dalam Ringkasan untuk mengawal tapisan DNS.',
 'Starting protection…':'Mengaktifkan perlindungan…','Stopping protection…':'Menghentikan perlindungan…','Saved. Enable Adblock in Overview to apply.':'Disimpan. Aktifkan Adblock dalam Ringkasan untuk guna.',
 'Allowlist':'Dibenarkan','Blocklist':'Disekat','Services':'Servis','Protection summary':'Ringkasan perlindungan',
 'Allow domains through Adblock.':'Benarkan domain melalui Adblock.','Block domains using DNS.':'Sekat domain melalui DNS.',
 'Rule priority':'Keutamaan peraturan','Allowlist takes priority':'Senarai dibenarkan diutamakan',
 'Search domains':'Cari domain','Add':'Tambah','Import':'Import','Export':'Eksport','Export requested':'Eksport diminta',
 'Edit as text':'Sunting teks','Done':'Selesai','Remove domain?':'Buang domain?','Remove domains':'Buang domain',
 'List too large':'Senarai terlalu besar','No matching domains.':'Tiada domain sepadan.','Already listed':'Sudah tersenarai',
 'Invalid':'Tidak sah','Duplicates':'Pendua','Conflicts':'Konflik','Read only':'Baca sahaja',
 'Saved. Reload requested.':'Disimpan. Muat semula diminta.','Saved. Reload from Overview.':'Disimpan. Muat semula dari Ringkasan.',
 'Discard unsaved changes?':'Buang perubahan yang belum disimpan?','Lists changed. Refresh before saving.':'Senarai berubah. Segarkan halaman dahulu.',
 'Cannot read domain lists. Refresh to retry.':'Gagal membaca senarai. Segarkan halaman.',
 'Legacy rules still active':'Peraturan lama masih aktif','Use one domain per line. Save changes to apply.':'Satu domain setiap baris. Simpan untuk guna.',

 'Enable ad blocking?':'Aktifkan sekatan iklan?', 'Save all pending settings and reload?':'Simpan semua tetapan dan muat semula?',
 'All bundled ad domains. Some sites or apps may stop working.':'Semua domain iklan. Sesetengah laman atau aplikasi mungkin terganggu.',
 'Common ads, mobile ad networks and trackers.':'Iklan biasa, rangkaian iklan mudah alih dan penjejak.',
 'Common advertising domains.':'Domain iklan biasa.',
 'YouTube video ads may still appear. Other enabled feeds can also block ads.':'Iklan video YouTube mungkin masih muncul. Sumber lain juga boleh menyekat iklan.',
 'The first enabled rule also starts Adblock with its configured feeds.':'Peraturan pertama turut mengaktifkan Adblock dengan sumber yang dipilih.',
 'Browser':'Pelayar','Stream':'Penstriman','Gamers':'Permainan','Shop':'Belian','Social & Chat':'Sosial & Sembang','Cloud':'Awan','Other':'Lain-lain',
 'Manage All Feeds':'Urus semua sumber','Reset Default Feeds':'Pulihkan sumber lalai','Apply':'Guna','Save changes':'Simpan perubahan',
 'Domain':'Domain','Remove':'Buang','Unavailable':'Tiada data','No recent status':'Tiada status terkini',
 'Blocked Services':'Servis disekat','Overview':'Ringkasan','Protection active':'Perlindungan aktif','Updating':'Mengemas kini',
 'Active feeds':'Sumber aktif','Blocked domains':'Domain disekat','Feed health':'Status sumber','Auto recovery':'Pemulihan automatik',
 'Auto Restore':'Pulih automatik','Auto Retry':'Cuba semula automatik','Retry interval':'Sela cubaan','Backup now':'Buat sandaran',
 'Restore now':'Pulihkan','DNS statistics':'Statistik DNS','Advanced information':'Maklumat lanjutan','Appearance':'Paparan',
 'Block ads':'Sekat iklan','Search services':'Cari servis','Categories':'Kategori','All services':'Semua servis','Blocked':'Disekat',
 'Allowed':'Dibenarkan','Block category':'Sekat kategori','Unblock category':'Buka sekatan kategori','Save changes':'Simpan perubahan',
 'Reset':'Tetapkan semula','Edit':'Sunting','Active':'Aktif','Unsaved changes':'Perubahan belum disimpan','No matching services.':'Tiada padanan.',
 'Reload':'Muat semula','Stop':'Henti','Suspend':'Jeda','Resume':'Sambung','Save & Reload':'Simpan & muat semula',
 'Save & Restart':'Simpan & mula semula','Failed':'Gagal','Updated':'Terkini','Restored':'Dipulihkan','Retrying':'Mencuba semula',
 'Disabled':'Dimatikan','Paused':'Dijeda','Stopped':'Dihentikan','Error':'Ralat','Search results':'Hasil carian',
 'Website ads':'Iklan laman web','Mobile ad networks':'Rangkaian iklan mudah alih','Ad trackers':'Penjejak iklan',
 'Extra ad domains':'Domain iklan tambahan','Manual service blocks':'Sekatan manual','Add domain':'Tambah domain',
 'Backup':'Sandaran','Manage feeds':'Urus sumber','Language':'Bahasa','Performance mode':'Mod prestasi','Accent':'Warna',
 'Protection profile':'Profil perlindungan','Activity log':'Log aktiviti','Settings':'Tetapan','Filter':'Tapis','Controls':'Kawalan',
 'Save':'Simpan','Refresh report':'Muat semula laporan','Last update':'Kemas kini','No report yet':'Belum ada laporan',
 'Queries':'Pertanyaan','Estimated':'Anggaran','Top domains':'Domain teratas','Default':'Lalai','Theme':'Tema',
 'Stop DNS filtering for all devices?':'Hentikan penapisan DNS untuk semua peranti?',
 'Restore the matching saved lists?':'Pulihkan senarai sandaran yang sepadan?',
 'Apply this action to %s services?':'Guna tindakan ini untuk %s servis?',
 'Feed selection':'Pilihan sumber','No saved lists':'Tiada sandaran','No services blocked':'Tiada servis disekat',
 'Block access to YouTube':'Sekat akses YouTube','Saving…':'Menyimpan…','Services':'Servis','Last action':'Tindakan terakhir',
 'Use DNS Report to enable capture.':'Aktifkan rakaman melalui tetapan laporan DNS.',
 'Saved. Adblock was asked to reload DNS filtering.':'Disimpan. Muat semula penapisan DNS diminta.'
};
const pref = k => { try {return localStorage.getItem('hab.'+k)} catch {return null} };
const savedLang = pref('lang');
const lang = savedLang === null ? 'en' : (savedLang || document.documentElement.lang.split('-')[0]);
const tr = s => lang==='ms' && words[s] ? words[s] : lang==='en' ? s : _(s);
const palette = {gold:'#ffb52b',mint:'#52deac',blue:'#77b6ff',violet:'#c29bff'};
const brand = () => E('span',{class:'hab-logo','aria-hidden':'true'});
function appearance(page) {
 const field=(name,key,entries,fn)=>{
  const sel=E('select',{'aria-label':tr(name)},entries.map(([id,label])=>E('option',{value:id},label)));
  sel.value=pref(key) ?? (key==='lang' ? 'en' : '');
  sel.onchange=()=>{
   if(key==='lang'&&!window.confirm(lang === 'ms' ? 'Muat semula halaman? Perubahan belum disimpan akan hilang.' : 'Reload page? Unsaved edits will be lost.')){sel.value=pref(key) ?? (key==='lang' ? 'en' : '');return}
   try{localStorage.setItem('hab.'+key,sel.value)}catch{}
   fn(sel.value);
  };
  return E('label',{class:'hab-row'},[tr(name),sel]);
 };
 const paint=k=>palette[k]?page.style.setProperty('--hab-accent',palette[k]):page.style.removeProperty('--hab-accent');
 const motion=k=>page.dataset.still=String(k==='on');
 paint(pref('accent'));motion(pref('motion'));
 return E('details',{class:'hab-box'},[E('summary',{},tr('Appearance')),
  field('Language','lang',[['',tr('Theme')],['en','English'],['ms','Bahasa Melayu']],()=>location.reload()),
  field('Performance mode','motion',[['',tr('Theme')],['on','ON']],motion),
  field('Accent','accent',[['',tr('Theme')],...Object.keys(palette).map(k=>[k,k])],paint)]);
}

return baseclass.extend({
 tr, brand,
 applyChanges(ui){
  // LuCI signals completion by event. apply() may return immediately.
  return new Promise((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timer);document.removeEventListener('uci-applied',done)};
   const done=()=>{cleanup();resolve()};
   const fail=e=>{cleanup();reject(e)};
   const timer=setTimeout(()=>fail(Error(tr('Apply not confirmed. Check pending changes.'))),60000);
   document.addEventListener('uci-applied',done);
   try{Promise.resolve(ui.changes.apply()).catch(fail)}catch(e){fail(e)}
  });
 },
 entries(mask){return [463,8,28,45424].reduce((v,n,i)=>v+(mask[i]==='1'?n:0),0).toLocaleString('en')},
	page(title, children) {
		const theme = String(L.media() || '').split('/').filter(Boolean).pop() || '';
		const page = E('section', { class: 'hab', 'data-theme': theme });
		if(!document.documentElement.hasAttribute('data-darkmode') && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
			page.dataset.dark='true';
		page.append(E('link', { rel: 'stylesheet', href: L.resource('hornet-adblock/design.css') + '?v=460rc11' }),
			E('header', { class: 'hab-heading' }, [E('h2', {}, title)]), ...children);
		if (page.querySelector('.hab-hero')) {
			page.append(appearance(page), E('footer',{class:'hab-credit'},['Hornet Adblock Mod  •  v4.6.0-rc11  •  ',E('a',{href:'https://github.com/H-Rifki/Adblock-mod/tree/dev/adblock-v4.6.0-rc11',target:'_blank',rel:'noopener'},'H-Rifki ↗')]));
		}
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
