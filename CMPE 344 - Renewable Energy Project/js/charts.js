/* charts.js — small hand-built SVG charts. No chart libraries. */
(function () {
  'use strict';

  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function dayLabel(iso) {
    var parts = String(iso).split('-');
    return Number(parts[2]) + ' ' + (MONTHS[Number(parts[1]) - 1] || '');
  }

  function fmt(value) {
    return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
  }

  function aggregate(rows) {
    var map = {};
    rows.forEach(function (row) {
      var day = String(row.reading_time).slice(0, 10);
      if (!map[day]) map[day] = { date: day, generated: 0, exported: 0 };
      map[day].generated += Number(row.generated_kwh) || 0;
      map[day].exported += Number(row.exported_kwh) || 0;
    });
    return Object.keys(map).sort().map(function (key) { return map[key]; });
  }

  function niceMax(value) {
    if (value <= 0) return 10;
    var magnitude = Math.pow(10, Math.floor(Math.log10(value)));
    var step = magnitude / 2;
    return Math.ceil(value / step) * step;
  }

  function readings(container, rows, opts) {
    opts = opts || {};
    var data = aggregate(rows);
    if (!data.length) {
      container.innerHTML = '<div class="chart chart--empty"><p>No readings in this range.</p></div>';
      return;
    }

    var W = 960, H = 300;
    var left = 54, right = 16, top = 18, bottom = 38;
    var plotW = W - left - right, plotH = H - top - bottom;
    var max = niceMax(Math.max.apply(null, data.map(function (d) {
      return Math.max(d.generated, d.exported);
    })));
    var band = plotW / data.length;
    var barW = Math.min(11, Math.max(2, band * 0.42));
    var parts = [];

    parts.push('<svg class="chart__svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' +
      (opts.label ? String(opts.label).replace(/"/g, '') : 'Generated and exported energy') + '">');
    parts.push('<g class="chart__grid">');
    for (var t = 0; t <= 4; t++) {
      var value = max * t / 4;
      var y = top + plotH - (plotH * t / 4);
      parts.push('<line x1="' + left + '" y1="' + y + '" x2="' + (W - right) + '" y2="' + y + '"/>');
      parts.push('<text x="' + (left - 10) + '" y="' + (y + 3) + '" text-anchor="end">' + fmt(value) + '</text>');
    }
    parts.push('</g>');
    parts.push('<text class="chart__unit" x="8" y="' + (top - 4) + '">kWh</text>');

    var labelStep = Math.max(1, Math.ceil(data.length / 8));
    data.forEach(function (day, index) {
      var cx = left + band * index + band / 2;
      var genH = (day.generated / max) * plotH;
      var expY = top + plotH - (day.exported / max) * plotH;
      var delay = Math.min(index * 14, 260);
      if (index % labelStep === 0 || index === data.length - 1) {
        parts.push('<text class="chart__xlabel" x="' + cx + '" y="' + (H - 12) + '" text-anchor="middle">' + dayLabel(day.date) + '</text>');
      }
      parts.push('<rect class="chart__bar" x="' + (cx - barW / 2) + '" y="' + (top + plotH - genH) +
        '" width="' + barW + '" height="' + Math.max(genH, 0) + '" rx="1" style="animation-delay:' + delay + 'ms">' +
        '<title>' + dayLabel(day.date) + ' — generated ' + fmt(day.generated) + ' kWh</title></rect>');
      if (index > 0) {
        var prev = data[index - 1];
        var px = left + band * (index - 1) + band / 2;
        var py = top + plotH - (prev.exported / max) * plotH;
        parts.push('<line class="chart__line" x1="' + px + '" y1="' + py + '" x2="' + cx + '" y2="' + expY + '"/>');
      }
      parts.push('<circle class="chart__point" cx="' + cx + '" cy="' + expY + '" r="2.6" style="animation-delay:' + delay + 'ms">' +
        '<title>' + dayLabel(day.date) + ' — exported ' + fmt(day.exported) + ' kWh</title></circle>');
    });

    parts.push('<line class="chart__axis" x1="' + left + '" y1="' + (top + plotH) + '" x2="' + (W - right) + '" y2="' + (top + plotH) + '"/>');
    parts.push('</svg>');
    container.innerHTML = '<div class="chart">' + parts.join('') + '</div>';
  }

  function sparkline(values, opts) {
    opts = opts || {};
    if (!values || !values.length) return '';
    var W = opts.width || 420, H = opts.height || 58;
    var max = Math.max.apply(null, values) || 1;
    var min = Math.min.apply(null, values);
    var range = Math.max(max - min, max * 0.15, 1);
    var step = W / Math.max(values.length - 1, 1);
    var points = values.map(function (value, index) {
      return [index * step, H - 4 - ((value - min) / range) * (H - 10)];
    });
    var line = points.map(function (p, i) {
      return (i === 0 ? 'M' : 'L') + p[0].toFixed(1) + ' ' + p[1].toFixed(1);
    }).join(' ');
    var area = line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z';
    var last = points[points.length - 1];
    return '<svg class="spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true">' +
      '<path class="spark__area" d="' + area + '"/>' +
      '<path class="spark__line" d="' + line + '" pathLength="1"/>' +
      '<circle class="spark__end" cx="' + last[0].toFixed(1) + '" cy="' + last[1].toFixed(1) + '" r="2.4"/>' +
      '</svg>';
  }

  window.Charts = { readings: readings, sparkline: sparkline, aggregate: aggregate };
})();
