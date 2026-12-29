// The price table of the Terms page takes the prices of today from the server: the one place they are written (super admin, Payments, Prices;
// SQL 0077). Without internet the table stays as it is in terms.html. The address and the public key are those of src/config/cloud.js (tests/frontPage.test.js).
(function () {
    var rs = function (n) { return '\u20b9' + n.toLocaleString('en-IN'); };
    var place = function (i, last) { return i === last && last > 0 ? (i + 1) + 'th rig and more, each' : (['1st', '2nd', '3rd'][i] || (i + 1) + 'th') + ' rig'; };
    var good = function (l) { return Array.isArray(l) && l.length === 4 && l.every(function (n) { return Number.isInteger(n) && n > 0; }); };
    fetch('https://xfmienkhenkykgljprsk.supabase.co/rest/v1/rpc/drillrig_list_prices', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: 'sb_publishable_DkH4r-qi-iFo4MzNMjPPiA_Gc34oY3o' }, body: '{}' })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (p) {
            if (!p || !good(p.month) || !good(p.year)) return;
            var body = document.getElementById('prices');
            body.textContent = '';
            p.year.forEach(function (y, i) {
                var tr = body.insertRow();
                [place(i, 3), rs(y), rs(p.month[i])].forEach(function (t) { tr.insertCell().textContent = t; });
            });
            var half = p.year.map(function (y) { return y - Math.round(y / 2); });
            document.getElementById('half').textContent = half.slice(0, 3).map(rs).join(', ') + ' and ' + rs(half[3]);
            var sums = document.getElementById('sums'); var first = 0; var later = 0;
            if (!sums) return; // an older page kept on the phone
            sums.textContent = '';
            [0, 1, 2].forEach(function (i) {
                var tr = sums.insertRow(); first += half[i]; later += p.year[i];
                [i ? (i + 1) + ' rigs together' : '1 rig', rs(first), rs(later)].forEach(function (t) { tr.insertCell().textContent = t; });
            });
        }).catch(function () { /* no internet: the table of the page */ });
}());
