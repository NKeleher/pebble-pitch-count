// Spike: PebbleKit JS bridge between the watch and Dugout Relief's relay.
//
// Runs in the Pebble mobile app while the watch app is open. iOS runs it in
// JavaScriptCore, so this sticks to XMLHttpRequest, setTimeout and
// localStorage: no fetch, no WebCrypto.
//
// Watch -> relay: {Seq, Count, BatterFirst, PitcherNo}: change number n, the
// pitcher's count now, the first pitch to their last batter, and which
// pitcher of the game this is (a higher number from either side wins). Posted as is; the
// relay's answer goes back to the watch as Acked.
// Relay -> watch: the page posts {total, name, limit, bands, sport}; they go
// to the watch as Total, Name, Limit, Bands and Sport.

// The emulator's JS runs on the computer, so localhost reaches `fastapi dev`.
// For a watch, set this to an address the phone can reach.
var RELAY = localStorage.getItem("relay") || "http://localhost:8000";
var CHANNEL = localStorage.getItem("channel") || "spike";
var BASE = RELAY + "/api/v1/watch-spike/" + CHANNEL;

var LINK_WAITING = 0;
var LINK_OK = 1;
var LINK_OFFLINE = 2;

// ── To the watch: one message at a time, newest values merged ───────────────
var pending = null;
var sending = false;

function toWatch(dict) {
  pending = pending || {};
  for (var k in dict) pending[k] = dict[k];
  flush();
}

function flush() {
  if (sending || !pending) return;
  var dict = pending;
  pending = null;
  sending = true;
  Pebble.sendAppMessage(
    dict,
    function () {
      sending = false;
      flush();
    },
    function (e) {
      sending = false;
      console.log("to watch failed: " + JSON.stringify(e && e.error));
      // Put it back under anything newer, and try again shortly.
      var merged = dict;
      for (var k in pending || {}) merged[k] = pending[k];
      pending = merged;
      setTimeout(flush, 1000);
    }
  );
}

// ── Relay ────────────────────────────────────────────────────────────────────
function request(method, url, body, done) {
  var xhr = new XMLHttpRequest();
  xhr.open(method, url);
  xhr.setRequestHeader("Content-Type", "application/json");
  xhr.onload = function () {
    if (xhr.status >= 200 && xhr.status < 300) {
      var data = null;
      try {
        data = JSON.parse(xhr.responseText);
      } catch (err) {
        return done("bad json");
      }
      done(null, data);
    } else {
      done("http " + xhr.status);
    }
  };
  xhr.onerror = function () {
    done("network");
  };
  xhr.send(body ? JSON.stringify(body) : null);
}

function postState(seq, count, batterFirst, pitcherNo) {
  var sentAt = Date.now();
  request(
    "POST",
    BASE + "/messages",
    {
      dir: "w2p",
      body: {
        op: "count",
        seq: seq,
        count: count,
        batterFirst: batterFirst,
        pitcherNo: pitcherNo,
        sentAt: sentAt,
      },
    },
    function (err, data) {
      if (err) {
        console.log("post " + seq + " failed: " + err);
        return toWatch({ Link: LINK_OFFLINE });
      }
      console.log(
        "post " + seq + " (count " + count + ") ok in " + (Date.now() - sentAt) +
          " ms, instance " + data.instance
      );
      toWatch({ Link: LINK_OK, Acked: seq });
    }
  );
}

// Long-poll what the phone page says (its total). The server holds each
// request up to 25 s, so this costs one request a wait, not one a second.
var after = 0;
function poll() {
  request(
    "GET",
    BASE + "/messages?dir=p2w&after=" + after + "&wait=25",
    null,
    function (err, data) {
      if (err) {
        console.log("poll failed: " + err);
        toWatch({ Link: LINK_OFFLINE });
        return setTimeout(poll, 3000);
      }
      // A poll answered: the relay is there, even with nothing to send.
      toWatch({ Link: LINK_OK });
      // The relay restarted (its numbers began again): start over with it.
      if (data.latest < after) {
        console.log("relay restarted (instance " + data.instance + "); starting over");
        after = 0;
        return setTimeout(poll, 0);
      }
      var msgs = data.messages || [];
      for (var i = 0; i < msgs.length; i++) {
        after = Math.max(after, msgs[i].seq);
        var b = msgs[i].body || {};
        var dict = {};
        if (typeof b.total === "number") dict.Total = b.total;
        if (typeof b.pitcherNo === "number") dict.PitcherNo = b.pitcherNo;
        if (typeof b.limit === "number") {
          dict.Limit = b.limit;
          dict.Name = String(b.name || "").slice(0, 15);
          dict.Bands = String(b.bands || "");
          dict.Sport = b.sport === "softball" ? 1 : 0;
        }
        toWatch(dict);
      }
      // Never 0 ms: a server answering at once would spin.
      setTimeout(poll, msgs.length ? 0 : 250);
    }
  );
}

Pebble.addEventListener("ready", function () {
  console.log("ready; relay " + BASE);
  // The first message tells the watch the JS is up, so it sends what it has.
  toWatch({ Link: LINK_WAITING });
  poll();
});

Pebble.addEventListener("appmessage", function (e) {
  var p = e.payload;
  if (typeof p.Seq === "number") postState(p.Seq, p.Count || 0, p.BatterFirst || 0, p.PitcherNo || 0);
});
