/* backdrops.js — one faint stroke-only line drawing per console route.
 *
 * Each value is an inline SVG string in an 800 x 600 viewBox. Styling,
 * placement, masking, fade transitions and print/reduced-motion rules live in
 * css/backdrop.css. Router calls setBackdrop(routeName) after each navigation.
 */
(function () {
  'use strict';

  function wrap(body) {
    return '<svg viewBox="0 0 800 600" fill="none" stroke="var(--backdrop-line)" stroke-width="1.2" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
  }

  function gear(cx, cy, outer, root, teeth) {
    var points = [];
    var steps = teeth * 4;
    for (var i = 0; i < steps; i++) {
      var angle = (i / steps) * Math.PI * 2 - Math.PI / 2;
      var radius = (i % 4 === 1 || i % 4 === 2) ? outer : root;
      var x = (cx + Math.cos(angle) * radius).toFixed(1);
      var y = (cy + Math.sin(angle) * radius).toFixed(1);
      points.push((i === 0 ? 'M' : 'L') + x + ' ' + y);
    }
    return points.join(' ') + ' Z';
  }

  function idCard(transform) {
    return '<g transform="' + transform + '">' +
      '<path d="M316 192 L506 188 L536 218 L538 478 L316 482 Z"/>' +
      '<rect x="397" y="206" width="46" height="9" rx="4"/>' +
      '<path d="M409 188 C 410 160 444 150 472 166"/>' +
      '<rect x="342" y="252" width="84" height="102" rx="3"/>' +
      '<circle cx="384" cy="286" r="17"/>' +
      '<path d="M352 342 C 358 318 374 308 384 308 C 398 308 412 320 418 342"/>' +
      '<path d="M342 224 L436 222 M446 270 L496 268 M446 292 L510 290 M446 314 L490 312"/>' +
      '<path d="M342 432 L342 456 M350 432 L350 456 M356 432 L356 456 M366 432 L366 456 ' +
        'M372 432 L372 456 M382 434 L382 456 M390 432 L390 456 M402 432 L402 456 ' +
        'M410 434 L410 456 M420 432 L420 456 M428 432 L428 456"/>' +
      '<path d="M342 466 L510 464"/>' +
      '</g>';
  }

  function tableBox(x, y, w, h, rows) {
    var body = '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="6"/>' +
      '<path d="M' + x + ' ' + (y + 30) + ' L' + (x + w) + ' ' + (y + 30) + '"/>';
    for (var i = 0; i < rows; i++) {
      var rowY = y + 47 + i * 21;
      if (rowY > y + h - 9) break;
      body += '<circle cx="' + (x + 17) + '" cy="' + rowY + '" r="3"/>' +
        '<path d="M' + (x + 29) + ' ' + rowY + ' L' + (x + w - 17) + ' ' + (rowY - 1) + '"/>';
    }
    return body;
  }

  var OVERVIEW = wrap(
    '<path d="M120 404 C 138 380 160 354 188 342 L246 322"/>' +
    '<path d="M264 318 L330 334 L360 340"/>' +
    '<path d="M374 350 L422 374 C 442 390 456 410 466 430 L478 462"/>' +
    '<path d="M476 482 L454 514 C 436 534 408 544 378 540 L250 552 C 222 554 194 540 174 520 L132 484 C 118 468 114 438 120 404"/>' +
    '<path d="M206 512 C 252 486 292 466 336 470 C 368 474 398 490 432 502"/>' +
    '<path d="M196 524 C 244 498 286 478 332 482 C 366 486 398 502 430 516"/>' +
    '<path d="M38 594 C 106 560 152 534 196 512 C 234 494 280 474 316 446 C 340 428 360 404 378 378"/>' +
    '<path d="M56 600 C 124 568 174 544 216 522 C 256 502 296 488 332 462 C 356 446 378 418 396 390"/>' +
    '<path d="M212 408 L270 400 L274 440 L218 448 Z"/>' +
    '<path d="M286 402 L340 410 L334 446 L282 438 Z"/>' +
    '<path d="M228 464 L282 456 L288 490 L236 498 Z"/>' +
    '<path d="M300 458 L360 466 L354 502 L296 494 Z"/>' +
    '<path d="M382 402 L424 412 L418 446 L378 436 Z"/>' +
    '<path d="M390 466 L430 474 L424 506 L386 498 Z"/>' +
    '<path stroke-dasharray="2 7" d="M270 420 C 280 408 286 404 300 408"/>' +
    '<path stroke-dasharray="2 7" d="M332 426 C 350 420 364 414 382 416"/>' +
    '<path stroke-dasharray="2 7" d="M336 478 C 350 472 364 470 382 476"/>' +
    '<path stroke-dasharray="2 7" d="M274 474 C 268 486 260 494 248 498"/>' +
    '<path stroke-dasharray="2 7" d="M402 448 C 406 460 408 468 412 480"/>' +
    '<path stroke-dasharray="2 7" d="M170 330 C 190 304 232 280 278 276 C 322 272 366 288 394 318"/>' +
    '<circle cx="172" cy="330" r="4"/><circle cx="396" cy="320" r="4"/>' +
    '<path d="M698 118 L696 168 M698 118 L688 134 M698 118 L707 132"/>' +
    '<path d="M714 188 L714 420 M714 188 L710 420 M714 188 L718 420"/>' +
    '<path d="M120 574 C 210 566 310 570 394 578"/>'
  );

  var SITES = wrap(
    '<path d="M68 468 C 82 416 128 382 196 372 C 260 362 316 384 374 400 C 444 418 522 414 604 436 C 674 456 724 492 708 532 C 690 568 600 584 488 576 C 366 568 250 574 162 548 C 132 540 112 530 92 512"/>' +
    '<path d="M120 464 C 138 424 184 402 244 400 C 306 398 354 420 408 434 C 464 448 530 450 590 470 C 636 486 660 510 644 532 C 620 560 540 558 456 548 C 368 538 276 540 208 520 C 166 508 132 492 120 464"/>' +
    '<path d="M178 462 C 194 434 228 422 270 422 C 318 422 354 438 402 450 C 448 462 500 462 548 478 C 584 490 598 510 578 526 C 548 544 476 536 410 528 C 340 520 268 520 232 502 C 202 488 182 476 178 462"/>' +
    '<path d="M234 456 C 246 440 268 434 296 436 C 334 438 366 452 398 460 C 430 468 458 474 472 492 C 480 508 448 520 406 512 C 356 504 300 504 268 488 C 248 478 240 468 234 456"/>' +
    '<path d="M294 454 C 314 444 350 448 374 458 C 396 468 412 484 392 496 C 370 506 328 500 306 486 C 292 476 286 462 294 454"/>' +
    '<path d="M330 468 C 342 462 360 466 364 476 C 366 486 350 492 338 486 C 328 480 324 472 330 468"/>' +
    '<g transform="translate(250 330)"><path d="M0 26 C -10 14 -24 2 -24 -10 C -24 -24 -12 -34 0 -34 C 14 -34 26 -23 26 -9 C 26 4 12 16 0 26 Z"/><circle cx="0" cy="-11" r="8"/></g>' +
    '<g transform="translate(548 300)"><path d="M0 26 C -10 14 -24 2 -24 -10 C -24 -24 -12 -34 0 -34 C 14 -34 26 -23 26 -9 C 26 4 12 16 0 26 Z"/><circle cx="0" cy="-11" r="8"/></g>' +
    '<g transform="translate(668 448)"><path d="M0 26 C -10 14 -24 2 -24 -10 C -24 -24 -12 -34 0 -34 C 14 -34 26 -23 26 -9 C 26 4 12 16 0 26 Z"/><circle cx="0" cy="-11" r="8"/></g>' +
    '<path stroke-dasharray="3 8" d="M278 334 C 350 292 440 286 532 312 S 640 386 662 432"/>' +
    '<path d="M662 442 L678 442 M670 434 L670 450 M92 196 L106 196 M99 189 L99 203"/>'
  );

  var UNITS = wrap(
    '<path d="M80 568 C 250 560 420 570 600 566 S 760 566 804 570"/>' +
    '<path d="M524 568 C 528 452 532 310 536 156"/>' +
    '<path d="M556 568 C 552 454 546 312 542 156"/>' +
    '<path d="M506 568 C 526 564 552 564 572 568"/>' +
    '<g transform="rotate(0 539 136)"><path d="M539 136 C 535 92 532 54 535 20 L539 8 L543 20 C 546 56 543 94 539 136"/></g>' +
    '<g transform="rotate(120 539 136)"><path d="M539 136 C 535 92 532 54 535 20 L539 8 L543 20 C 546 56 543 94 539 136"/></g>' +
    '<g transform="rotate(240 539 136)"><path d="M539 136 C 535 92 532 54 535 20 L539 8 L543 20 C 546 56 543 94 539 136"/></g>' +
    '<circle cx="539" cy="136" r="7"/>' +
    '<path d="M120 412 L232 402 L246 460 L132 470 Z"/>' +
    '<path d="M170 407 L176 465 M104 441 L240 435"/>' +
    '<path d="M96 462 L230 450 L246 524 L108 538 Z"/>' +
    '<path d="M122 458 L132 534 M188 453 L198 528 M102 490 L238 478"/>' +
    '<path d="M118 538 L116 554 M230 526 L232 542"/>' +
    '<path d="M248 448 L392 434 L412 506 L266 522 Z"/>' +
    '<path d="M278 445 L288 516 M340 439 L358 509 M256 484 L402 470"/>' +
    '<path d="M280 522 L278 538 M396 508 L398 524"/>' +
    '<path d="M612 486 C 678 476 748 480 804 492"/>' +
    '<path d="M620 508 C 684 500 748 504 804 514"/>' +
    '<path d="M650 480 L650 509 M710 480 L710 509 M770 484 L770 513"/>' +
    '<path d="M632 526 C 692 520 746 524 802 532"/>' +
    '<path d="M642 546 C 700 542 752 546 804 552"/>' +
    '<path d="M636 438 L742 432 L746 476 M656 436 L654 478"/>' +
    '<path d="M668 552 L668 570 M712 544 L714 572 M758 554 L758 568"/>'
  );

  var READINGS = wrap(
    '<path d="M104 74 L380 69"/><path d="M400 68 L678 64 L686 300"/>' +
    '<path d="M690 320 L692 548 L420 543"/><path d="M400 542 L116 540 L108 306"/>' +
    '<path d="M106 286 L104 74"/>' +
    '<path d="M148 100 L144 520 M196 72 L192 280 M192 310 L190 540 M244 70 L240 545 ' +
      'M292 68 L288 270 M288 298 L286 546 M340 68 L336 548 M388 67 L384 280 M384 308 L382 548 ' +
      'M436 66 L432 546 M484 65 L480 262 M480 290 L478 546 M532 65 L528 544 M580 64 L576 250 ' +
      'M576 280 L574 544 M628 64 L624 544"/>' +
    '<path d="M118 120 L678 110 M116 170 L390 165 M402 165 L678 160 M116 220 L280 218 ' +
      'M292 217 L676 210 M116 270 L678 260 M116 320 L364 316 M376 315 L674 310 ' +
      'M116 370 L678 360 M116 420 L478 414 M490 413 L686 408 M116 470 L310 468 ' +
      'M322 467 L688 460 M118 520 L678 514"/>' +
    '<path d="M122 430 C 160 424 176 380 208 372 C 238 364 248 412 278 420 C 306 428 330 356 360 322 ' +
      'C 386 292 404 336 430 346 C 456 356 474 300 502 256 C 528 216 548 246 572 286 ' +
      'C 596 324 620 318 646 260 C 664 218 678 210 694 224"/>' +
    '<circle cx="208" cy="372" r="3"/><circle cx="360" cy="322" r="3"/>' +
    '<circle cx="502" cy="256" r="3"/><circle cx="646" cy="260" r="3"/>' +
    '<path d="M154 500 L260 498 M610 118 L664 116"/>'
  );

  var MAINTENANCE = wrap(
    '<path d="' + gear(228, 178, 64, 50, 10) + '"/>' +
    '<circle cx="228" cy="178" r="27"/><circle cx="228" cy="178" r="8"/>' +
    '<path d="' + gear(648, 430, 74, 58, 12) + '"/>' +
    '<circle cx="648" cy="430" r="31"/><circle cx="648" cy="430" r="9"/>' +
    '<g transform="rotate(-33 420 300)">' +
      '<path d="M280 276 L580 268"/><path d="M282 306 L580 316"/>' +
      '<path d="M280 276 C 252 260 224 266 206 286 L230 300 L214 318 C 236 332 264 326 282 306"/>' +
      '<circle cx="606" cy="292" r="52"/><circle cx="606" cy="292" r="20"/>' +
    '</g>' +
    '<g transform="rotate(36 420 300)">' +
      '<path d="M240 270 L330 266 C 346 266 356 276 356 290 L358 308 C 358 322 348 332 332 332 ' +
        'L242 336 C 220 336 204 322 204 304 C 204 286 220 272 240 270 Z"/>' +
      '<path d="M236 274 L238 332 M260 272 L262 334 M284 270 L286 333 M308 268 L310 332"/>' +
      '<path d="M358 291 L650 291"/><path d="M358 307 L650 307"/>' +
      '<path d="M650 291 L694 283 L696 315 L650 307"/>' +
    '</g>' +
    '<path d="M112 492 C 170 470 218 482 268 502 S 364 534 438 520 C 502 508 566 532 640 526"/>' +
    '<path d="M586 116 L590 150 M570 128 L604 138"/>'
  );

  var ALERTS = wrap(
    '<path d="M60 562 C 190 556 300 566 426 560 S 650 562 780 566"/>' +
    '<path d="M480 558 C 492 472 506 360 512 286"/>' +
    '<path d="M548 558 C 542 472 536 360 534 286"/>' +
    '<path d="M489 462 C 510 452 534 452 552 462"/>' +
    '<path d="M500 390 C 514 384 532 384 546 390"/>' +
    '<path d="M508 318 C 518 314 530 314 540 318"/>' +
    '<path d="M508 286 L538 286 L540 258 L506 258 Z"/>' +
    '<path d="M506 258 C 504 236 514 222 523 218 C 532 222 542 236 540 258"/>' +
    '<path d="M523 218 L523 202 M498 286 L548 286 M516 258 L516 286 M530 258 L530 286"/>' +
    '<path d="M570 212 A 70 70 0 0 1 594 248"/><path d="M582 186 A 100 100 0 0 1 616 252"/>' +
    '<path d="M598 158 A 132 132 0 0 1 638 256"/>' +
    '<path d="M476 212 A 70 70 0 0 0 452 248"/><path d="M464 186 A 100 100 0 0 0 430 252"/>' +
    '<path d="M540 238 L632 198 M544 250 L634 262"/>' +
    '<path d="M452 558 C 458 534 472 518 494 510 M560 558 C 566 542 576 532 590 528"/>' +
    '<path d="M74 582 C 140 574 208 586 276 580 M566 584 C 640 576 704 586 782 578"/>' +
    '<path d="M648 524 C 690 516 724 520 756 528"/>' +
    '<path d="M128 194 L146 194 M137 185 L137 203"/>'
  );

  var BILLING = wrap(
    '<path d="M312 468 C 300 450 302 404 302 340 L300 206 C 300 156 348 122 442 120 ' +
      'C 534 118 610 150 612 214 L616 354 C 618 408 622 452 606 476 C 592 496 562 500 528 500 ' +
      'L362 500 C 334 500 318 488 312 468 Z"/>' +
    '<circle cx="464" cy="278" r="98"/>' +
    '<path d="M464 180 L464 192 M528 197 L521 208 M572 240 L561 247 M586 278 L573 278 ' +
      'M572 320 L561 313 M530 360 L523 348 M464 376 L464 364 M400 356 L407 345 ' +
      'M356 318 L369 314 M342 278 L355 278 M358 236 L369 243 M400 198 L407 209"/>' +
    '<path d="M464 278 L516 214"/><circle cx="464" cy="278" r="7"/>' +
    '<path d="M464 278 L451 296"/>' +
    '<path d="M356 396 L576 394 L582 446 L360 450 Z"/>' +
    '<path d="M402 396 L404 448 M446 395 L448 448 M490 395 L492 447 M534 394 L536 447"/>' +
    '<ellipse cx="378" cy="422" rx="8" ry="13"/>' +
    '<path d="M428 408 L418 424 L434 424 M429 408 L429 436"/>' +
    '<circle cx="467" cy="416" r="6"/><circle cx="467" cy="427" r="6"/>' +
    '<path d="M504 414 C 504 404 522 404 522 414 C 522 422 506 430 504 437 L524 437"/>' +
    '<path d="M558 408 C 548 410 546 424 550 432 C 558 441 568 434 566 424 C 564 416 554 416 550 422"/>' +
    '<circle cx="460" cy="146" r="6"/><circle cx="588" cy="468" r="6"/>' +
    '<path d="M286 516 C 246 536 212 558 170 572 M628 512 C 664 530 700 544 744 552"/>'
  );

  var ADMIN = wrap(
    idCard('rotate(-15 420 335) translate(-64 -8)') +
    idCard('rotate(1 420 335)') +
    idCard('rotate(16 420 335) translate(68 12)') +
    '<path d="M180 116 L196 116 M188 108 L188 124 M668 176 L684 176 M676 168 L676 184"/>'
  );

  var SCHEMA = wrap(
    tableBox(86, 138, 152, 96, 3) +
    tableBox(296, 86, 168, 112, 4) +
    tableBox(518, 148, 160, 96, 3) +
    tableBox(624, 330, 146, 108, 4) +
    tableBox(400, 338, 160, 106, 4) +
    tableBox(166, 350, 152, 96, 3) +
    tableBox(218, 488, 172, 78, 2) +
    '<path d="M238 186 C 258 174 276 160 296 146"/>' +
    '<path d="M464 148 C 482 160 498 170 518 180"/>' +
    '<path d="M380 198 C 388 248 420 298 458 338"/>' +
    '<path d="M164 234 C 176 280 200 320 228 350"/>' +
    '<path d="M318 398 C 346 390 374 388 400 390"/>' +
    '<path d="M560 392 C 582 386 604 382 624 382"/>' +
    '<path d="M470 444 C 466 464 448 476 410 490"/>' +
    '<circle cx="240" cy="184" r="3"/><circle cx="294" cy="147" r="3"/>' +
    '<circle cx="466" cy="150" r="3"/><circle cx="516" cy="181" r="3"/>' +
    '<circle cx="382" cy="200" r="3"/><circle cx="456" cy="336" r="3"/>' +
    '<circle cx="166" cy="236" r="3"/><circle cx="226" cy="348" r="3"/>' +
    '<circle cx="320" cy="398" r="3"/><circle cx="398" cy="390" r="3"/>' +
    '<circle cx="562" cy="392" r="3"/><circle cx="622" cy="382" r="3"/>' +
    '<path d="M56 476 L70 476 M63 469 L63 483 M724 88 L738 88 M731 81 L731 95"/>' +
    '<path d="M76 532 L724 520 M78 544 L602 534"/>'
  );

  var BACKDROPS = {
    overview: OVERVIEW,
    sites: SITES,
    units: UNITS,
    readings: READINGS,
    maintenance: MAINTENANCE,
    alerts: ALERTS,
    billing: BILLING,
    admin: ADMIN,
    schema: SCHEMA
  };

  var activeLayer = null;

  function setBackdrop(route) {
    var root = document.querySelector('.page-backdrop');
    if (!root) return;
    var key = Object.prototype.hasOwnProperty.call(BACKDROPS, route) ? route : 'overview';
    if (activeLayer && activeLayer.getAttribute('data-route') === key) return;

    if (activeLayer) {
      var oldLayer = activeLayer;
      oldLayer.classList.remove('is-visible');
      setTimeout(function () {
        if (oldLayer.parentNode) oldLayer.parentNode.removeChild(oldLayer);
      }, 240);
    }

    var next = document.createElement('div');
    next.className = 'page-backdrop__layer';
    next.setAttribute('data-route', key);
    next.innerHTML = BACKDROPS[key];
    root.appendChild(next);
    // Force a style flush so the opacity transition runs from the new layer.
    void next.offsetWidth;
    next.classList.add('is-visible');
    activeLayer = next;
  }

  window.Backdrops = BACKDROPS;
  window.setBackdrop = setBackdrop;
})();
