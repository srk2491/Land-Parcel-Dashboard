(function () {
  "use strict";
  var state = { page: "overview", parcels: [], data: null, locations: [], search: "", constituency: "all", taluk: "all", status: "all", sort: "id", selected: null, toastTimer: null };
  var $ = function (selector) { return document.querySelector(selector); };
  var $$ = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var statusNames = {};
  function areaInGuntas(p) { return Number(p.areaAcres || 0) * 40 + Number(p.areaGuntas || 0); }
  function statusKey(label) { return String(label || "other").toLocaleLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"") || "other"; }
  function formatExtent(acres, guntas) { return Number(acres || 0) + " ac " + Number(guntas || 0) + " g"; }
  function normalizedArea(acres, guntas) {
    var total = Number(acres || 0) * 40 + Number(guntas || 0);
    return { acres: Math.floor(total / 40), guntas: total % 40 };
  }
  function formatNormalized(acres, guntas) {
    var a = normalizedArea(acres, guntas);
    return a.acres + " ac " + a.guntas + " g";
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }
  function showToast(message) {
    var toast = $("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 2600);
  }
  function setPage(page) {
    state.page = page;
    $("#overview-page").classList.toggle("hidden", page !== "overview");
    $("#parcels-page").classList.toggle("hidden", page !== "parcels");
    $$(".nav-item").forEach(function (button) {
      var active = button.getAttribute("data-page") === page;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    $("#crumb-current").textContent = page === "overview" ? "Overview" : "Parcel register";
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (page === "parcels") $("#search-input").focus({ preventScroll: true });
  }
  function getStatus(p, key) {
    return (p.statusExtents || []).find(function (entry) { return entry.key === key; });
  }
  function renderSummary() {
    var total = state.parcels.reduce(function (sum,p) { return sum + areaInGuntas(p); },0);
    var available = state.parcels.filter(function (p) { return (p.statusExtents || []).some(function (entry) { return entry.key === "available" || entry.label.toLocaleLowerCase() === "available at site"; }); });
    var availableArea = available.reduce(function (sum,p) { return sum + areaInGuntas(p); },0);
    $("#parcel-count").textContent = state.parcels.length.toLocaleString("en-IN");
    $("#nav-count").textContent = state.parcels.length.toLocaleString("en-IN");
    $("#total-area").textContent = formatNormalized(Math.floor(total/40),total%40);
    $("#available-count").textContent = available.length.toLocaleString("en-IN");
    $("#available-area").textContent = formatNormalized(Math.floor(availableArea/40),availableArea%40) + " recorded in the available status";
    $("#photo-count").textContent = state.parcels.filter(function (p) { return Boolean(p.photo); }).length.toLocaleString("en-IN");
    renderConstituencyChart();
    renderStatusChart();
    renderLargest();
  }
  function renderConstituencyChart() {
    var groups = {};
    state.parcels.forEach(function (p) {
      var key = p.constituency || "Not shown";
      groups[key] = groups[key] || { count: 0, guntas: 0 };
      groups[key].count += 1;
      groups[key].guntas += areaInGuntas(p);
    });
    var rows = Object.keys(groups).map(function (name) { return { name: name, count: groups[name].count, guntas: groups[name].guntas }; }).sort(function (a,b) { return b.guntas - a.guntas; });
    var max = Math.max.apply(null, rows.map(function (r) { return r.guntas; })) || 1;
    $("#constituency-chart").innerHTML = rows.map(function (r) {
      return '<div class="constituency-row"><div class="constituency-name" title="' + escapeHtml(r.name) + '">' + escapeHtml(r.name) + '</div><div class="bar-track"><div class="bar-fill" style="width:' + Math.max(2,Math.round(r.guntas/max*100)) + '%"></div></div><div class="constituency-total"><strong>' + r.count + '</strong> parcels · ' + formatNormalized(Math.floor(r.guntas/40),r.guntas%40) + '</div></div>';
    }).join("");
  }
  function renderStatusChart() {
    var groups = {};
    state.parcels.forEach(function (parcel) { (parcel.statusExtents || []).forEach(function (entry) { var label = entry.label || "Other"; groups[label] = (groups[label] || 0) + 1; }); });
    var rows = Object.keys(groups).map(function (label) { return { key: statusKey(label), label: label, count: groups[label] }; });
    var max = Math.max.apply(null, rows.map(function (r) { return r.count; })) || 1;
    $("#status-chart").innerHTML = rows.map(function (r) {
      return '<div class="status-item"><div class="status-item-top"><span class="status-name">' + escapeHtml(r.label) + '</span><strong class="status-count">' + r.count + '</strong></div><div class="status-track"><div class="status-fill" style="width:' + Math.max(2,Math.round(r.count/max*100)) + '%"></div></div></div>';
    }).join("");
  }
  function renderLargest() {
    var largest = state.parcels.slice().sort(function (a,b) { return areaInGuntas(b)-areaInGuntas(a); }).slice(0,5);
    $("#largest-list").innerHTML = largest.map(function (p) {
      return '<button type="button" class="largest-row" data-open-id="' + p.id + '"><span class="parcel-number">' + String(p.id).padStart(2,"0") + '</span><span><span class="largest-village">' + escapeHtml(p.village) + '</span><span class="largest-location">' + escapeHtml(p.constituency) + ' · ' + escapeHtml(p.taluk) + ' · Survey ' + escapeHtml(p.surveyNo) + '</span></span><span class="largest-area">' + formatExtent(p.areaAcres,p.areaGuntas) + '</span></button>';
    }).join("");
    $$("[data-open-id]").forEach(function (button) { button.addEventListener("click",function () { openParcel(Number(button.getAttribute("data-open-id"))); }); });
  }
  function fillFilters() {
    var constituencies = Array.from(new Set(state.parcels.map(function (p) { return p.constituency; }))).sort();
    var taluks = Array.from(new Set(state.parcels.map(function (p) { return p.taluk; }))).sort();
    $("#constituency-filter").innerHTML = '<option value="all">All constituencies</option>' + constituencies.map(function (v) { return '<option value="' + escapeHtml(v) + '">' + escapeHtml(v) + '</option>'; }).join("");
    $("#taluk-filter").innerHTML = '<option value="all">All taluks</option>' + taluks.map(function (v) { return '<option value="' + escapeHtml(v) + '">' + escapeHtml(v) + '</option>'; }).join("");
    var labels = Array.from(new Set(state.parcels.reduce(function (all,p) { return all.concat((p.statusExtents || []).map(function (entry) { return entry.label; })); },[]))).sort();
    $("#status-filter").innerHTML = '<option value="all">All status tags</option>' + labels.map(function (label) { var key = statusKey(label); statusNames[key] = label; return '<option value="' + escapeHtml(key) + '">' + escapeHtml(label) + '</option>'; }).join("");
  }
  function filteredParcels() {
    var search = state.search.trim().toLocaleLowerCase();
    var result = state.parcels.filter(function (p) {
      var matchesSearch = !search || [p.id,p.constituency,p.taluk,p.hobli,p.village,p.surveyNo].join(" ").toLocaleLowerCase().indexOf(search) >= 0;
      var matchesConstituency = state.constituency === "all" || p.constituency === state.constituency;
      var matchesTaluk = state.taluk === "all" || p.taluk === state.taluk;
      var matchesStatus = state.status === "all" || (p.statusExtents || []).some(function (entry) { return (entry.key || statusKey(entry.label)) === state.status; });
      return matchesSearch && matchesConstituency && matchesTaluk && matchesStatus;
    });
    if (state.sort === "area-desc") result.sort(function (a,b) { return areaInGuntas(b)-areaInGuntas(a); });
    else if (state.sort === "area-asc") result.sort(function (a,b) { return areaInGuntas(a)-areaInGuntas(b); });
    else if (state.sort === "village") result.sort(function (a,b) { return a.village.localeCompare(b.village); });
    else result.sort(function (a,b) { return a.id-b.id; });
    return result;
  }
  function statusChips(p, limit) {
    var entries = p.statusExtents || [];
    if (!entries.length) return '<span class="location-sub">No status extent entered</span>';
    return entries.slice(0,limit || 2).map(function (entry) {
      return '<span class="status-chip ' + escapeHtml(entry.key) + '" title="' + escapeHtml(entry.label + ': ' + formatExtent(entry.acres,entry.guntas)) + '">' + escapeHtml(entry.label) + '</span>';
    }).join("") + (entries.length > (limit || 2) ? '<span class="status-chip">+' + (entries.length-(limit || 2)) + '</span>' : "");
  }
  function renderRows() {
    var rows = filteredParcels();
    $("#result-count").textContent = rows.length + (rows.length === 1 ? " parcel shown" : " parcels shown");
    $("#table-footer-count").textContent = "Showing " + rows.length + " of " + state.parcels.length + " parcels";
    var hasFilters = Boolean(state.search || state.constituency !== "all" || state.taluk !== "all" || state.status !== "all");
    $("#clear-filters").classList.toggle("hidden",!hasFilters);
    $("#empty-state").classList.toggle("hidden",rows.length !== 0);
    $(".parcel-table").classList.toggle("hidden",rows.length === 0);
    $("#parcel-table-body").innerHTML = rows.map(function (p) {
      var location = '<div class="location-main">' + escapeHtml(p.village) + '</div><div class="location-sub">' + escapeHtml(p.hobli) + ' hobli · ' + escapeHtml(p.taluk) + ' taluk</div>';
      var photo = p.photo ? '<img class="photo-thumb" src="' + escapeHtml(p.photo) + '" alt="GPS photo for parcel ' + p.id + '" loading="lazy">' : '<span class="location-sub">—</span>';
      return '<tr class="parcel-row" data-open-id="' + p.id + '" tabindex="0" aria-label="Open parcel ' + p.id + ', ' + escapeHtml(p.village) + ', survey ' + escapeHtml(p.surveyNo) + '"><td class="id-cell">' + String(p.id).padStart(3,"0") + '</td><td>' + location + '</td><td class="survey-cell">' + escapeHtml(p.surveyNo) + '</td><td class="constituency-cell">' + escapeHtml(p.constituency) + '</td><td class="area-cell">' + formatExtent(p.areaAcres,p.areaGuntas) + '</td><td><div class="status-chips">' + statusChips(p,2) + '</div></td><td class="photo-cell">' + photo + '</td></tr>';
    }).join("");
    $$(".parcel-row").forEach(function (row) {
      row.addEventListener("click",function () { openParcel(Number(row.getAttribute("data-open-id"))); });
      row.addEventListener("keydown",function (event) { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); openParcel(Number(row.getAttribute("data-open-id"))); } });
    });
  }
  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    var units = ["B", "KB", "MB", "GB"];
    var value = Number(bytes);
    var unit = 0;
    while (value >= 1024 && unit < units.length - 1) { value /= 1024; unit += 1; }
    return value.toFixed(unit === 0 ? 0 : 1) + " " + units[unit];
  }
  function loadParcelMedia(parcelId, mediaId) {
    mediaId = mediaId || parcelId;
    var target = $("#field-media");
    if (!target) return;
    target.innerHTML = '<p class="media-loading">Loading site photos and videos…</p>';
    if (!window.LandParcelMedia || !window.LandParcelMedia.ready()) {
      target.innerHTML = '<p class="media-readonly">Online photo and video storage has not been configured yet.</p>';
      return;
    }
    Promise.all([window.LandParcelMedia.list(mediaId), window.LandParcelMedia.getAccess()]).then(function (results) {
      renderParcelMedia(parcelId, mediaId, results[0], results[1]);
    }).catch(function () {
      if (state.selected && state.selected.id === parcelId) {
        $("#field-media").innerHTML = '<p class="media-error">The media library could not be loaded. Try closing and reopening this parcel.</p>';
      }
    });
  }
  function renderParcelMedia(parcelId, mediaId, items, access) {
    if (!state.selected || state.selected.id !== parcelId) return;
    var cards = items.map(function (item) {
      var url = item.url;
      var preview = item.mediaType === "video"
        ? '<video controls preload="metadata" src="' + escapeHtml(url) + '" aria-label="Video for parcel ' + parcelId + '"></video>'
        : '<a href="' + escapeHtml(url) + '" target="_blank" rel="noreferrer"><img src="' + escapeHtml(url) + '" alt="Uploaded site photo: ' + escapeHtml(item.fileName) + '" loading="lazy"></a>';
      return '<article class="media-card">' + preview + '<div class="media-card-info"><strong title="' + escapeHtml(item.fileName) + '">' + escapeHtml(item.fileName) + '</strong><span>' + (item.mediaType === "video" ? "Video" : "Photo") + ' · ' + formatBytes(item.sizeBytes) + '</span></div></article>';
    }).join("");
    var editor = access.isAdmin
      ? '<a class="media-signin" href="/media-admin.html?parcel=' + encodeURIComponent(mediaId) + '">Manage photos and videos for this parcel</a>'
      : (!access.signedIn
        ? '<a class="media-signin" href="/media-admin.html?parcel=' + encodeURIComponent(mediaId) + '">Sign in to upload media</a>'
        : '<p class="media-readonly">Media editing is restricted to approved editors.</p>');
    var empty = items.length ? '' : '<p class="media-empty">No high-resolution photos or videos have been uploaded for this parcel yet.</p>';
    $("#field-media").innerHTML = '<p class="media-visibility-note">Uploaded media is visible to people who can open this dashboard.</p>' + (items.length ? '<div class="media-gallery">' + cards + '</div>' : empty) + editor;
  }
  function renderDrawer(p) {
    var surveyed = state.locations.find(function (row) { return row.isActive && (Number(row.sourceParcelId) === Number(p.id) || Number(row.displayNumber || row.siteNumber) === Number(p.id)); });
    var statuses = (p.statusExtents || []).length ? p.statusExtents.map(function (entry) {
      return '<div class="drawer-status"><span class="drawer-status-name">' + escapeHtml(entry.label) + '</span><span class="drawer-status-area">' + formatExtent(entry.acres,entry.guntas) + '</span></div>';
    }).join("") : '<div class="drawer-status"><span class="drawer-status-name">No status extent entered</span></div>';
    var surveyedSection = surveyed
      ? '<section class="drawer-section"><div class="drawer-section-head"><h3>Field survey record</h3><span>Updated ' + escapeHtml(new Date(surveyed.updatedAt).toLocaleDateString()) + '</span></div><div class="detail-grid"><div class="detail-field"><div class="detail-label">Geometry</div><div class="detail-value">' + (!surveyed.geometryType ? 'Coordinates pending' : surveyed.geometryType === 'point' ? 'Location pin' : surveyed.coordinates.length + '-vertex boundary') + '</div></div><div class="detail-field"><div class="detail-label">Surveyed status</div><div class="detail-value">' + escapeHtml(surveyed.status) + '</div></div><div class="detail-field"><div class="detail-label">Survey source</div><div class="detail-value">' + escapeHtml(surveyed.coordinateSource) + '</div></div><div class="detail-field"><div class="detail-label">Survey date</div><div class="detail-value">' + escapeHtml(surveyed.surveyDate || 'Not entered') + '</div></div></div>' + (surveyed.coordinates ? '<p class="source-caption">' + surveyed.coordinates.map(function (point, index) { return (index + 1) + '. ' + Number(point[0]).toFixed(7) + ', ' + Number(point[1]).toFixed(7); }).join('<br>') + '</p><button class="drawer-source-link" type="button" data-export-location="' + p.id + '">Download site KMZ for Google Earth</button>' : '') + '</section>'
      : '<section class="drawer-section"><div class="drawer-section-head"><h3>Field survey record</h3><span>Coordinates pending</span></div><p class="source-caption">No surveyed coordinates have been added for this parcel yet.</p></section>';
    $("#drawer-content").innerHTML = '<div class="drawer-content">' +
      '<div class="drawer-title-row"><div><div class="drawer-id">' + (p.id <= 79 ? 'REGISTER NO. ' : 'SITE NO. ') + String(p.id).padStart(3,"0") + '</div><h2 class="drawer-title">' + escapeHtml(p.village) + '</h2><p class="drawer-subtitle">' + escapeHtml(p.hobli) + ' hobli · ' + escapeHtml(p.taluk) + ' taluk</p></div></div>' +
      '<div class="drawer-area"><div><span>' + (surveyed ? 'Surveyed site extent' : 'Reported parcel extent') + '</span><strong>' + formatExtent(p.areaAcres,p.areaGuntas) + '</strong></div><small>' + (p.page ? 'Source page ' + p.page : 'Field entry') + '</small></div>' +
      '<div class="detail-grid">' +
        '<div class="detail-field"><div class="detail-label">Survey number</div><div class="detail-value">' + escapeHtml(p.surveyNo) + '</div></div>' +
        '<div class="detail-field"><div class="detail-label">Assembly constituency</div><div class="detail-value">' + escapeHtml(p.constituency) + '</div></div>' +
        '<div class="detail-field"><div class="detail-label">Taluk</div><div class="detail-value">' + escapeHtml(p.taluk) + '</div></div>' +
        '<div class="detail-field"><div class="detail-label">Hobli</div><div class="detail-value">' + escapeHtml(p.hobli) + '</div></div>' +
      '</div>' +
      '<section class="drawer-section"><div class="drawer-section-head"><h3>' + (surveyed ? 'Current site status' : 'Status extents recorded') + '</h3><span>' + (surveyed ? 'Field survey entry' : 'As entered in PDF') + '</span></div><div class="drawer-status-list">' + statuses + '</div><p class="source-caption">' + (surveyed ? 'Status and extent entered by an approved editor.' : 'Status amounts are copied from their source columns. They may not reconcile with the parcel extent.') + '</p></section>' +
      surveyedSection +
      '<section class="drawer-section media-library-section"><div class="drawer-section-head"><h3>Site photos &amp; videos</h3><span>High-resolution uploads</span></div><div id="field-media"><p class="media-loading">Loading site photos and videos…</p></div></section>' +
      (p.page ? '<section class="drawer-section"><div class="drawer-section-head"><h3>GPS site photograph from PDF</h3><span>PDF row ' + String(p.id).padStart(3,"0") + '</span></div><img class="source-photo" src="' + escapeHtml(p.photo) + '" alt="Source GPS photo for ' + escapeHtml(p.village) + '"></section>' +
      '<section class="drawer-section"><div class="drawer-section-head"><h3>Source row</h3><span>page ' + p.page + ' of 8</span></div><img class="source-row-image" src="' + escapeHtml(p.sourceRow) + '" alt="Original source row for parcel ' + p.id + ' on page ' + p.page + '"><p class="source-caption">The source row retains the Kannada locality spelling and the full remarks printed in the PDF.</p><a class="drawer-source-link" href="./source/land-details-20-11-2026.pdf#page=' + p.page + '" target="_blank" rel="noreferrer">Open this page in the source PDF</a></section>' : '') +
      '</div>';
  }
  function exportLocationKml(id) {
    var row = state.locations.find(function (item) { return item.isActive && (Number(item.sourceParcelId) === Number(id) || Number(item.displayNumber || item.siteNumber) === Number(id)); });
    if (!row) return;
    function xml(value) { return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;'); }
    var name = row.village + ' · Survey ' + row.surveyNo;
    var detail = ['Site No.: ' + (row.displayNumber || row.siteNumber), 'Village: ' + row.village, 'Survey No.: ' + row.surveyNo, 'Constituency: ' + row.constituency, 'Taluk: ' + row.taluk, 'Status: ' + row.status, 'Extent: ' + row.areaAcres + ' acres ' + row.areaGuntas + ' guntas', 'Source: ' + row.coordinateSource].join('\n');
    var geometry = row.geometryType === 'point'
      ? '<Point><coordinates>' + row.coordinates[0][1] + ',' + row.coordinates[0][0] + ',0</coordinates></Point>'
      : '<Polygon><outerBoundaryIs><LinearRing><coordinates>' + row.coordinates.concat([row.coordinates[0]]).map(function (point) { return point[1] + ',' + point[0] + ',0'; }).join(' ') + '</coordinates></LinearRing></outerBoundaryIs></Polygon>';
    var content = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>' + xml(name) + '</name><Placemark><name>' + xml(name) + '</name><description>' + xml(detail) + '</description><Style><PolyStyle><color>7f00cc66</color><outline>1</outline></PolyStyle><LineStyle><color>ff00804b</color><width>3</width></LineStyle></Style>' + geometry + '</Placemark></Document></kml>';
    window.LandParcelGeoExport.downloadKmz(content, 'site-' + String(row.displayNumber || row.siteNumber).padStart(3, '0') + '-survey.kmz');
  }
  function openParcel(id) {
    var p = state.parcels.find(function (parcel) { return parcel.id === id; });
    if (!p) return;
    state.selected = p;
    renderDrawer(p);
    $("#drawer-backdrop").classList.remove("hidden");
    $("#parcel-drawer").classList.add("open");
    $("#parcel-drawer").setAttribute("aria-hidden","false");
    document.body.style.overflow = "hidden";
    $("#close-drawer").focus();
    loadParcelMedia(p.id, p.mediaParcelId || p.id);
  }
  function closeDrawer() {
    $("#parcel-drawer").classList.remove("open");
    $("#parcel-drawer").setAttribute("aria-hidden","true");
    $("#drawer-backdrop").classList.add("hidden");
    document.body.style.overflow = "";
    state.selected = null;
  }
  function clearFilters() {
    state.search = ""; state.constituency = "all"; state.taluk = "all"; state.status = "all"; state.sort = "id";
    $("#search-input").value = ""; $("#constituency-filter").value = "all"; $("#taluk-filter").value = "all"; $("#status-filter").value = "all"; $("#sort-select").value = "id";
    renderRows();
  }
  function csvEscape(value) { return '"' + String(value == null ? "" : value).replace(/"/g,'""') + '"'; }
  function exportCsv() {
    var rows = filteredParcels();
    var headers = ['Register No.','Assembly constituency','Taluk','Hobli','Village','Survey No.','Acres','Guntas','Status tags'];
    var lines = [headers].concat(rows.map(function (p) {
      return [p.id,p.constituency,p.taluk,p.hobli,p.village,p.surveyNo,p.areaAcres,p.areaGuntas,(p.statusExtents||[]).map(function (s) { return s.label + ' (' + formatExtent(s.acres,s.guntas) + ')'; }).join('; ')];
    })).map(function (line) { return line.map(csvEscape).join(','); });
    var blob = new Blob(['\ufeff' + lines.join('\r\n')],{type:'text/csv;charset=utf-8;'});
    var link = document.createElement('a');
    link.href = URL.createObjectURL(blob); link.download = 'land-parcels-visible-rows.csv'; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(link.href);
    showToast(rows.length + ' parcel rows exported');
  }
  function bindEvents() {
    $$(".nav-item").forEach(function (button) { button.addEventListener("click",function () { setPage(button.getAttribute("data-page")); }); });
    $("#open-register").addEventListener("click",function () { setPage("parcels"); });
    $("#see-all").addEventListener("click",function () { setPage("parcels"); });
    $("#search-input").addEventListener("input",function (event) { state.search = event.target.value; renderRows(); });
    $("#constituency-filter").addEventListener("change",function (event) { state.constituency = event.target.value; renderRows(); });
    $("#taluk-filter").addEventListener("change",function (event) { state.taluk = event.target.value; renderRows(); });
    $("#status-filter").addEventListener("change",function (event) { state.status = event.target.value; renderRows(); });
    $("#sort-select").addEventListener("change",function (event) { state.sort = event.target.value; renderRows(); });
    $("#clear-filters").addEventListener("click",clearFilters);
    $("#reset-empty").addEventListener("click",clearFilters);
    $("#export-csv").addEventListener("click",exportCsv);
    $("#close-drawer").addEventListener("click",closeDrawer);
    $("#drawer-backdrop").addEventListener("click",closeDrawer);
    $("#drawer-content").addEventListener("click",function (event) { var button = event.target.closest('[data-export-location]'); if (button) exportLocationKml(button.getAttribute('data-export-location')); });
    document.addEventListener("keydown",function (event) {
      if (event.key === "Escape" && $("#parcel-drawer").classList.contains("open")) closeDrawer();
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") { event.preventDefault(); setPage("parcels"); $("#search-input").focus(); }
    });
  }
  function applySiteRecords() {
    var entries = state.locations || [];
    var merged = state.data.parcels.map(function (source) {
      var row = entries.find(function (item) { return Number(item.sourceParcelId) === Number(source.id); });
      if (!row) return Object.assign({}, source);
      if (!row.isActive) return null;
      return Object.assign({}, source, { village: row.village, constituency: row.constituency,
        taluk: row.taluk, hobli: row.hobli, surveyNo: row.surveyNo, areaAcres: row.areaAcres,
        areaGuntas: row.areaGuntas, sourceParcelId: row.sourceParcelId, surveyRecordId: row.id,
        statusExtents: [{ key: statusKey(row.status), label: row.status, acres: row.areaAcres, guntas: row.areaGuntas }] });
    }).filter(Boolean);
    entries.filter(function (row) { return !row.sourceParcelId && row.isActive; }).forEach(function (row) {
      merged.push({ id: row.displayNumber || row.siteNumber, mediaParcelId: row.siteNumber, sourceParcelId: null, surveyRecordId: row.id,
        village: row.village, constituency: row.constituency, taluk: row.taluk, hobli: row.hobli,
        surveyNo: row.surveyNo, areaAcres: row.areaAcres, areaGuntas: row.areaGuntas,
        statusExtents: [{ key: statusKey(row.status), label: row.status, acres: row.areaAcres, guntas: row.areaGuntas }],
        page: null, photo: null, sourceRow: null });
    });
    state.parcels = merged;
    var registerEyebrow = $("#parcels-page .eyebrow");
    if (registerEyebrow) registerEyebrow.innerHTML = 'LAND PARCEL REGISTER <span class="eyebrow-line"></span> ' + state.parcels.length + ' RECORDS';
  }
  function init() {
    bindEvents();
    fetch("./data/parcels.json").then(function (response) { if (!response.ok) throw new Error("Could not load parcel data"); return response.json(); }).then(function (data) {
      state.data = data; state.parcels = data.parcels; fillFilters(); renderSummary(); renderRows();
      if (window.LandParcelMedia && window.LandParcelMedia.ready()) {
        window.LandParcelMedia.listSites().then(function (rows) {
          state.locations = rows; applySiteRecords(); fillFilters(); renderSummary(); renderRows();
          if (state.selected && state.parcels.some(function (p) { return p.id === state.selected.id; })) renderDrawer(state.selected);
          var liveRequested = Number(new URLSearchParams(window.location.search).get("parcel"));
          if (Number.isInteger(liveRequested) && state.parcels.some(function (p) { return p.id === liveRequested; }) && (!state.selected || state.selected.id !== liveRequested)) openParcel(liveRequested);
        }).catch(function () {});
      }
      var requestedParcel = Number(new URLSearchParams(window.location.search).get("parcel"));
      if (Number.isInteger(requestedParcel) && state.parcels.some(function (p) { return p.id === requestedParcel; })) openParcel(requestedParcel);
    }).catch(function () {
      $("#parcel-count").textContent = "Unavailable";
      $("#result-count").textContent = "Parcel data could not be loaded";
      showToast("Refresh the page to load the PDF-derived parcel register");
    });
  }
  init();
})();
