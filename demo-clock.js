// 体験版だけの「試す時刻」（0025）。本番の画面（app/web/）には入れない（tools/demo/build-demo.js が index.html にだけ足す）
//   夜に開くと「営業時間外」で「今すぐ」が押せないので、時刻を選んで朝・昼の流れを試せるようにする
//   - 選べるのは「いまの時刻」（初めの値）／「平日の朝 7:20」（0026）／「平日の朝 7:40」／「平日の昼 12:10」。選ぶと ?t=0740 などを付けてページを開き直す
//   - ページ全体の時計（Date）を同じだけずらす。画面・サーバーのまね（demo-backend.js）・できあがりまでの時間・取り消せるかの判定が、みな同じ時計を見る
//     時計はずらした時刻から進む。demo-backend.js より先に読む
//   - 平日：日本時間の今日が土日なら、次の月曜にする
(function () {
  'use strict';
  var TIMES = { '0720': [7, 20], '0740': [7, 40], '1210': [12, 10] };
  var CHOICES = [['', 'いまの時刻'], ['0720', '平日の朝 7:20'], ['0740', '平日の朝 7:40'], ['1210', '平日の昼 12:10']];
  var t = null;
  try { t = new URLSearchParams(location.search).get('t'); } catch (e) { t = null; }
  if (!Object.prototype.hasOwnProperty.call(TIMES, t)) t = '';

  if (t) {
    var RealDate = Date, realNow = RealDate.now.bind(RealDate);
    var jst = new RealDate(realNow() + 9 * 3600000);
    var wd = jst.getUTCDay(), add = wd === 6 ? 2 : wd === 0 ? 1 : 0;
    var hm = TIMES[t];
    var target = RealDate.UTC(jst.getUTCFullYear(), jst.getUTCMonth(), jst.getUTCDate() + add, hm[0] - 9, hm[1]);
    var offset = target - realNow();
    // new Date()・Date.now() だけをずらす。日時を渡した new Date(x) はそのまま。instanceof Date はどちらでも通る
    var Shifted = function Date() {
      if (!(this instanceof Shifted)) return new RealDate(realNow() + offset).toString();
      if (!arguments.length) return new RealDate(realNow() + offset);
      return new (Function.prototype.bind.apply(RealDate, [null].concat([].slice.call(arguments))))();
    };
    Shifted.prototype = RealDate.prototype;
    Shifted.now = function () { return realNow() + offset; };
    Shifted.UTC = RealDate.UTC;
    Shifted.parse = RealDate.parse;
    window.Date = Shifted;
  }

  // メニューの一番上の小さな選択（試験用のお支払いと同じ部品・同じ見た目）。メニューの画面の時だけ出す
  function mount() {
    // 上の帯（0026。#hd）の下、メニューの画面の一番上に置く
    var band = document.getElementById('hd'), main = document.getElementById('main');
    if (!band || !main) return;
    var wrap = document.createElement('div'); wrap.className = 'in'; wrap.id = 'demotimebox';
    var box = document.createElement('div'); box.className = 'paybox'; box.style.marginTop = '12px';
    var mock = document.createElement('div'); mock.className = 'paymock';
    var p = document.createElement('p'); p.textContent = '試す時刻';
    var sel = document.createElement('select'); sel.id = 'demotime'; sel.setAttribute('aria-label', '試す時刻');
    CHOICES.forEach(function (c) { var o = document.createElement('option'); o.value = c[0]; o.textContent = c[1]; sel.appendChild(o); });
    sel.value = t;
    sel.onchange = function () {
      var q = new URLSearchParams(location.search);
      if (sel.value) q.set('t', sel.value); else q.delete('t');
      var s = q.toString();
      location.href = location.pathname + (s ? '?' + s : '') + location.hash;
    };
    mock.appendChild(p); mock.appendChild(sel); box.appendChild(mock); wrap.appendChild(box);
    band.parentNode.insertBefore(wrap, band.nextSibling);
    var sync = function () { wrap.hidden = !main.querySelector('.hero'); };
    sync();
    new MutationObserver(sync).observe(main, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
