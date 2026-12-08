/* Builds a standards-compliant, uncompressed KMZ file containing doc.kml. */
(function (root) {
  'use strict';
  var encoder = new TextEncoder();
  function crc32(bytes) {
    var crc = -1;
    for (var i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (var bit = 0; bit < 8; bit += 1) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
    return (crc ^ -1) >>> 0;
  }
  function u16(view, offset, value) { view.setUint16(offset, value, true); }
  function u32(view, offset, value) { view.setUint32(offset, value >>> 0, true); }
  function kmzBytes(kml) {
    var name = encoder.encode('doc.kml'), body = encoder.encode(kml), crc = crc32(body);
    var local = new Uint8Array(30 + name.length + body.length), lv = new DataView(local.buffer);
    u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0);
    u16(lv, 10, 0); u16(lv, 12, 0x0021); u32(lv, 14, crc); u32(lv, 18, body.length); u32(lv, 22, body.length);
    u16(lv, 26, name.length); u16(lv, 28, 0); local.set(name, 30); local.set(body, 30 + name.length);
    var central = new Uint8Array(46 + name.length), cv = new DataView(central.buffer);
    u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800); u16(cv, 10, 0);
    u16(cv, 12, 0); u16(cv, 14, 0x0021); u32(cv, 16, crc); u32(cv, 20, body.length); u32(cv, 24, body.length);
    u16(cv, 28, name.length); u16(cv, 30, 0); u16(cv, 32, 0); u16(cv, 34, 0); u16(cv, 36, 0);
    u32(cv, 38, 0); u32(cv, 42, 0); central.set(name, 46);
    var end = new Uint8Array(22), ev = new DataView(end.buffer);
    u32(ev, 0, 0x06054b50); u16(ev, 4, 0); u16(ev, 6, 0); u16(ev, 8, 1); u16(ev, 10, 1);
    u32(ev, 12, central.length); u32(ev, 16, local.length); u16(ev, 20, 0);
    return new Blob([local, central, end], { type: 'application/vnd.google-earth.kmz' });
  }
  root.LandParcelGeoExport = {
    downloadKmz: function (kml, filename) {
      var url = URL.createObjectURL(kmzBytes(kml)), a = document.createElement('a');
      a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }
  };
})(window);
