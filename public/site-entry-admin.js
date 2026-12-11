(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var parcels = [], saved = [], current = null;
  function text(id) { return $(id).value.trim(); }
  function escapeHtml(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function setMessage(message, error) { var el = $('survey-validation'); el.textContent = message || ''; el.classList.toggle('error', Boolean(error)); }
  function staticParcel(id) { return parcels.find(function (p) { return Number(p.id) === Number(id); }); }
  function sourceRecord(id) { return saved.find(function (row) { return Number(row.sourceParcelId) === Number(id); }); }
  function recordByKey(key) { return saved.find(function (row) { return 'site:' + row.id === key; }); }
  function parseCoords() {
    var lines = text('site-coordinates').split(/\r?\n/).map(function (line) { return line.trim(); }).filter(Boolean);
    return lines.map(function (line, index) {
      var pieces = line.split(/[;,\s]+/).filter(Boolean);
      if (pieces.length !== 2 || !pieces.every(function (v) { return /^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(v); })) throw new Error('Line ' + (index + 1) + ': enter latitude and longitude, separated by a comma.');
      var lat = Number(pieces[0]), lng = Number(pieces[1]);
      if (lat < -90 || lat > 90) throw new Error('Line ' + (index + 1) + ': latitude must be between -90 and 90.');
      if (lng < -180 || lng > 180) throw new Error('Line ' + (index + 1) + ': longitude must be between -180 and 180.');
      return [lat, lng];
    });
  }
  function orient(a, b, c) { return (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]); }
  function intersects(a, b, c, d) {
    var o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b);
    return ((o1 > 0 && o2 < 0) || (o1 < 0 && o2 > 0)) && ((o3 > 0 && o4 < 0) || (o3 < 0 && o4 > 0));
  }
  function hasCrossings(coords) {
    if (!coords || coords.length < 4) return false;
    for (var i = 0; i < coords.length; i += 1) for (var j = i + 1; j < coords.length; j += 1) {
      if (j === i || j === i + 1 || (i === 0 && j === coords.length - 1)) continue;
      if (intersects(coords[i], coords[(i + 1) % coords.length], coords[j], coords[(j + 1) % coords.length])) return true;
    }
    return false;
  }
  function areaSqM(points) {
    var rad = Math.PI / 180, lat0 = points.reduce(function (sum, p) { return sum + p[0]; }, 0) / points.length * rad;
    var xy = points.map(function (p) { return [p[1] * rad * 6371008.8 * Math.cos(lat0), p[0] * rad * 6371008.8]; });
    var twice = 0; xy.forEach(function (p, i) { var n = xy[(i + 1) % xy.length]; twice += p[0] * n[1] - n[0] * p[1]; });
    return Math.abs(twice) / 2;
  }
  function validate() {
    var errors = [], warnings = [], shape = text('geometry-type'), coords = null, crossing = false;
    ['site-village','site-survey','site-constituency','site-taluk','site-hobli','site-status','site-acres','site-guntas','coordinate-source'].forEach(function (id) { if (!text(id)) errors.push('Complete all required site details.'); });
    if (shape === 'pending') {
      if (text('site-coordinates')) errors.push('Choose point or parcel boundary if you are entering coordinates.');
    } else {
      try { coords = parseCoords(); } catch (error) { errors.push(error.message); }
      if (coords) {
        if (shape === 'point' && coords.length !== 1) errors.push('A location pin needs exactly one coordinate pair.');
        if (shape === 'polygon' && coords.length < 3) errors.push('A parcel boundary needs at least three coordinate pairs.');
        var seen = new Set();
        coords.forEach(function (p, i) { var key = p[0].toFixed(8) + ',' + p[1].toFixed(8); if (seen.has(key)) errors.push('Coordinate pairs must not repeat.'); seen.add(key); if (i && p[0] === coords[i-1][0] && p[1] === coords[i-1][1]) errors.push('Adjacent vertices must be different.'); });
        if (shape === 'polygon' && coords.length >= 3) {
          crossing = hasCrossings(coords);
          if (crossing) warnings.push('Warning: the entered order makes the boundary lines cross. The points can still be saved and exported for a provisional Google Earth review; the KMZ will show numbered points and connecting lines, not a filled parcel.');
          else if (coords.length >= 3 && areaSqM(coords) < 1) errors.push('These vertices do not form a usable boundary. Check the coordinate order and values.');
        }
      }
    }
    var acres = Number(text('site-acres')), guntas = Number(text('site-guntas'));
    if (!Number.isFinite(acres) || acres < 0) errors.push('Acres must be zero or greater.');
    if (!Number.isFinite(guntas) || guntas < 0 || guntas >= 40) errors.push('Guntas must be at least 0 and less than 40.');
    return { errors: Array.from(new Set(errors)), warnings: Array.from(new Set(warnings)), crossing: crossing, coordinates: coords, geometryType: shape === 'pending' ? null : shape };
  }
  function selectRecord() {
    var key = $('survey-parcel').value;
    current = key === 'new' ? null : (key.indexOf('site:') === 0 ? recordByKey(key) : sourceRecord(key));
    if (key === 'new') {
      $('site-village').value = ''; $('site-survey').value = ''; $('site-constituency').value = '';
      $('site-taluk').value = ''; $('site-hobli').value = ''; $('site-status').value = '';
      $('site-acres').value = '0'; $('site-guntas').value = '0'; $('survey-date').value = '';
      $('coordinate-source').value = 'Field survey'; $('geometry-type').value = 'pending'; $('site-coordinates').value = '';
      $('remove-site').hidden = true; setMessage('New site: enter its details now. You can save it before coordinates are available.'); return;
    }
    var p = key.indexOf('site:') === 0 ? current : staticParcel(key);
    if (!p) return;
    $('site-village').value = current ? current.village : p.village;
    $('site-survey').value = current ? current.surveyNo : p.surveyNo;
    $('site-constituency').value = current ? current.constituency : p.constituency;
    $('site-taluk').value = current ? current.taluk : p.taluk;
    $('site-hobli').value = current ? current.hobli : p.hobli;
    $('site-status').value = current ? current.status : ((p.statusExtents || [])[0] || {}).label || '';
    $('site-acres').value = current ? current.areaAcres : p.areaAcres;
    $('site-guntas').value = current ? current.areaGuntas : p.areaGuntas;
    $('survey-date').value = current && current.surveyDate || '';
    $('coordinate-source').value = current && current.coordinateSource || 'Field survey';
    $('geometry-type').value = current && current.geometryType || 'pending';
    $('site-coordinates').value = current && current.coordinates ? current.coordinates.map(function (point) { return point[0] + ', ' + point[1]; }).join('\n') : '';
    $('remove-site').hidden = false;
    $('remove-site').textContent = key.indexOf('site:') === 0 ? 'Delete site permanently' : 'Remove from dashboard';
    setMessage(current && !current.isActive ? 'This source parcel is currently removed from the public dashboard. Save to restore it.' : current ? 'Saved site loaded. Change details or coordinates and save to update.' : 'Register details loaded. Add field information; saving keeps the original register values as the source record.');
  }
  function fillSiteOptions(preferred) {
    var options = ['<option value="new">＋ Add a new site</option>'];
    options = options.concat(parcels.map(function (p) { var row = sourceRecord(p.id); return '<option value="' + p.id + '">' + (row && !row.isActive ? 'Removed · ' : '') + 'PDF register ' + String(p.id).padStart(3, '0') + ' · ' + escapeHtml(p.village) + ' · Survey ' + escapeHtml(p.surveyNo) + '</option>'; }));
    options = options.concat(saved.filter(function (row) { return !row.sourceParcelId; }).map(function (row) { return '<option value="site:' + escapeHtml(row.id) + '">' + (row.isActive ? 'Added site ' : 'Removed site ') + String(row.displayNumber || row.siteNumber).padStart(3, '0') + ' · ' + escapeHtml(row.village) + ' · Survey ' + escapeHtml(row.surveyNo) + '</option>'; }));
    $('survey-parcel').innerHTML = options.join('');
    if (preferred && Array.prototype.some.call($('survey-parcel').options, function (o) { return o.value === preferred; })) $('survey-parcel').value = preferred;
  }
  function payload(result) {
    var key = $('survey-parcel').value;
    return { id: current && current.id || null, displayNumber: current && current.displayNumber || null,
      sourceParcelId: key !== 'new' && key.indexOf('site:') !== 0 ? Number(key) : null,
      geometryType: result.geometryType, coordinates: result.coordinates,
      constituency: text('site-constituency'), taluk: text('site-taluk'), hobli: text('site-hobli'),
      village: text('site-village'), surveyNo: text('site-survey'), status: text('site-status'),
      areaAcres: Number(text('site-acres')), areaGuntas: Number(text('site-guntas')),
      surveyDate: text('survey-date') || null, coordinateSource: text('coordinate-source') || 'Field survey' };
  }
  function makeKml(data, coords, crossing) {
    function xml(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
    var name = data.village + ' · Survey ' + data.surveyNo;
    var details = ['Site No.: ' + (data.displayNumber || data.siteNumber), 'Village: ' + data.village, 'Survey No.: ' + data.surveyNo, 'Constituency: ' + data.constituency, 'Taluk: ' + data.taluk, 'Status: ' + data.status, 'Extent: ' + data.areaAcres + ' acres ' + data.areaGuntas + ' guntas', 'Source: ' + data.coordinateSource].join('\n');
    var geometry = data.geometryType === 'point'
      ? '<Point><coordinates>' + coords[0][1] + ',' + coords[0][0] + ',0</coordinates></Point>'
      : crossing
        ? '<LineString><tessellate>1</tessellate><coordinates>' + coords.concat([coords[0]]).map(function (p) { return p[1] + ',' + p[0] + ',0'; }).join(' ') + '</coordinates></LineString>'
        : '<Polygon><outerBoundaryIs><LinearRing><coordinates>' + coords.concat([coords[0]]).map(function (p) { return p[1] + ',' + p[0] + ',0'; }).join(' ') + '</coordinates></LinearRing></outerBoundaryIs></Polygon>';
    var vertexPlacemarks = crossing ? coords.map(function (p, i) { return '<Placemark><name>Vertex ' + (i + 1) + '</name><Point><coordinates>' + p[1] + ',' + p[0] + ',0</coordinates></Point></Placemark>'; }).join('') : '';
    var exportDetails = crossing ? details + '\n\nPROVISIONAL: entered vertex order crosses. This file shows the numbered vertices and connecting lines for review; it does not represent a confirmed parcel boundary.' : details;
    return '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + xml(name) + '</name><Placemark><name>' + xml(name + (crossing ? ' · PROVISIONAL OUTLINE' : '')) + '</name><description>' + xml(exportDetails) + '</description><Style><PolyStyle><color>7f00cc66</color><outline>1</outline></PolyStyle><LineStyle><color>ff00804b</color><width>3</width></LineStyle></Style>' + geometry + '</Placemark>' + vertexPlacemarks + '</Document></kml>';
  }
  function exportKmz(record) {
    if (!record || !record.geometryType || !record.coordinates || !record.coordinates.length) { setMessage('Add coordinates before exporting a Google Earth file.', true); return; }
    LandParcelGeoExport.downloadKmz(makeKml(record, record.coordinates, record.geometryType === 'polygon' && hasCrossings(record.coordinates)), 'site-' + String(record.displayNumber || record.siteNumber).padStart(3, '0') + '.kmz');
  }
  function renderSaved() {
    var visible = saved.filter(function (row) { return row.isActive; });
    $('survey-count').textContent = visible.length + (visible.length === 1 ? ' active site' : ' active sites');
    if (!saved.length) { $('saved-sites').innerHTML = '<p class="empty">No survey records saved yet.</p>'; return; }
    $('saved-sites').innerHTML = saved.slice().sort(function (a,b) { return a.siteNumber-b.siteNumber; }).map(function (row) {
      var key = row.sourceParcelId ? String(row.sourceParcelId) : 'site:' + row.id;
      return '<div class="saved-site-row"><button type="button" class="saved-site" data-site-key="' + escapeHtml(key) + '"><strong>' + String(row.displayNumber || row.siteNumber).padStart(3, '0') + ' · ' + escapeHtml(row.village) + (row.isActive ? '' : ' · Removed') + '</strong><span>Survey ' + escapeHtml(row.surveyNo) + ' · ' + escapeHtml(row.geometryType === 'point' ? 'Location pin' : row.geometryType === 'polygon' ? row.coordinates.length + '-vertex boundary' : 'Coordinates pending') + '</span></button>' + (row.geometryType ? '<button type="button" class="site-kmz" data-kmz-id="' + escapeHtml(row.id) + '">KMZ</button>' : '') + '</div>';
    }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('.saved-site'), function (button) { button.addEventListener('click', function () { $('survey-parcel').value = button.dataset.siteKey; selectRecord(); window.scrollTo({ top: $('survey-form').offsetTop, behavior: 'smooth' }); }); });
    Array.prototype.forEach.call(document.querySelectorAll('.site-kmz'), function (button) { button.addEventListener('click', function () { var row = saved.find(function (r) { return r.id === button.dataset.kmzId; }); exportKmz(row); }); });
  }
  async function refresh(preferred) {
    saved = await LandParcelMedia.listSites(); fillSiteOptions(preferred); renderSaved(); selectRecord();
  }
  var didLoad = false;
  async function boot() {
    if (!window.LandParcelMedia || !LandParcelMedia.ready()) return;
    try {
      var access = await LandParcelMedia.getAccess();
      if (!access.isAdmin) return;
      if (didLoad) { await refresh($('survey-parcel').value || 'new'); return; }
      var response = await fetch('./data/parcels.json'); if (!response.ok) throw new Error('Could not load the register.');
      parcels = (await response.json()).parcels || [];
      fillSiteOptions('new'); await refresh('new'); didLoad = true;
    } catch (error) { setMessage(error.message || 'Could not load site records.', true); }
  }
  document.addEventListener('landparcel:authchanged', boot);
  $('survey-parcel').addEventListener('change', selectRecord);
  $('geometry-type').addEventListener('change', function () { var pending = text('geometry-type') === 'pending'; $('site-coordinates').required = !pending; if (pending) $('site-coordinates').value = ''; });
  $('download-kml').addEventListener('click', function () { var result = validate(); if (result.errors.length) { setMessage(result.errors.join(' '), true); return; } exportKmz(Object.assign(payload(result), { siteNumber: current ? current.siteNumber : ($('survey-parcel').value === 'new' ? 'new' : $('survey-parcel').value) })); setMessage(result.warnings.length ? result.warnings.join(' ') : 'Google Earth KMZ downloaded.'); });
  $('survey-form').addEventListener('submit', async function (event) {
    event.preventDefault(); var result = validate();
    if (result.errors.length) { setMessage(result.errors.join(' '), true); return; }
    var data = payload(result), button = $('save-survey'); button.disabled = true;
    var enteredSqM = (data.areaAcres + data.areaGuntas / 40) * 4046.8564224;
    if (result.geometryType === 'polygon' && !result.crossing && enteredSqM > 0) {
      var measuredSqM = areaSqM(result.coordinates), difference = Math.abs(measuredSqM - enteredSqM) / enteredSqM;
      if (difference > 0.2 && !window.confirm('Coordinate-based area is about ' + Math.round(measuredSqM) + ' m²; entered extent is about ' + Math.round(enteredSqM) + ' m². Check the coordinates and units. Save anyway?')) { button.disabled = false; return; }
    }
    try {
      var response = await LandParcelMedia.saveSite(data); var priorKey = data.sourceParcelId ? String(data.sourceParcelId) : (current ? 'site:' + current.id : null);
      await refresh(priorKey || 'new');
      if (response && !data.sourceParcelId) { $('survey-parcel').value = 'site:' + response.id; selectRecord(); }
    setMessage('Saved. The site record is shared on the dashboard; you can edit it or add coordinates later.' + (result.warnings.length ? ' ' + result.warnings.join(' ') : ''));
    } catch (error) { setMessage(error.message || 'Could not save this site.', true); }
    finally { button.disabled = false; }
  });
  $('remove-site').addEventListener('click', async function () {
    var key = $('survey-parcel').value, sourceId = key !== 'new' && key.indexOf('site:') !== 0 ? Number(key) : null;
    var label = text('site-village') || 'this site';
    var question = sourceId ? 'Remove ' + label + ' from the live dashboard? Its original PDF register row will remain in the source record.' : 'Permanently delete ' + label + ', its saved site data, and any uploaded site media?';
    if (!window.confirm(question)) return;
    var button = $('remove-site'); button.disabled = true;
    try {
      var target = current;
      if (!target && sourceId) { var created = await LandParcelMedia.saveSite(Object.assign(payload({ coordinates: null, geometryType: null }), { isActive: false })); target = { id: created.id, sourceParcelId: sourceId }; }
      if (!target) throw new Error('Select a saved site first.');
      await LandParcelMedia.removeSite(target); await refresh('new');
      setMessage(sourceId ? 'Removed from the live dashboard. Its original PDF source remains available.' : 'Site permanently deleted.');
    } catch (error) { setMessage(error.message || 'Could not remove the site.', true); }
    finally { button.disabled = false; }
  });
  boot();
})();
