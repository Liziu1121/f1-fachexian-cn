(() => {
  'use strict';

  const source = 'https://f1-fachexian.briskrhubarb8.chatgpt.site/api/';
  const isFresh = packet => Boolean(packet && Date.now() - packet.at < 15_000);
  const limit = (value, lower, upper) => Math.max(lower, Math.min(upper, value));
  const wrap = (value, length) => ((value % length) + length) % length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  function courseGeometry(layout) {
    const angle = (Number(layout.rotation) || 0) * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotate = (x, y) => [x * cos - y * sin, -x * sin - y * cos];
    const points = layout.x.map((x, index) => rotate(x, layout.y[index]));
    points.push(points[0]);
    const distance = [0];
    for (let index = 1; index < points.length; index++) {
      const [x, y] = points[index];
      const [beforeX, beforeY] = points[index - 1];
      distance.push(distance[index - 1] + Math.hypot(x - beforeX, y - beforeY));
    }
    const length = distance.at(-1);
    if (!Number.isFinite(length) || length < 1) return null;
    const x = points.map(point => point[0]);
    const y = points.map(point => point[1]);
    return {
      points, distance, length, mini: layout.mini ?? [],
      bounds: [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)],
      corners: (layout.corners ?? []).map(corner => ({ point: rotate(corner.x, corner.y), label: corner.label })),
    };
  }

  function trackPoint(course, travelled) {
    const distance = wrap(travelled, course.length);
    let left = 0;
    let right = course.distance.length - 1;
    while (right - left > 1) {
      const centre = Math.floor((left + right) / 2);
      if (course.distance[centre] <= distance) left = centre;
      else right = centre;
    }
    const a = course.points[left];
    const b = course.points[right];
    const ratio = (distance - course.distance[left]) / (course.distance[right] - course.distance[left] || 1);
    return [a[0] + (b[0] - a[0]) * ratio, a[1] + (b[1] - a[1]) * ratio];
  }

  function carDistance(car, at) {
    const elapsed = Math.max(0, at - car.at);
    const transition = Math.min(1, elapsed / 650);
    const destination = Math.min(car.limit, car.confirmed + car.speed * Math.min(elapsed, 4300));
    return reduced.matches ? car.confirmed : car.from + (destination - car.from) * transition;
  }

  function updateCars(rows, course, previous, at, stopped) {
    const cars = new Map();
    for (const row of rows) {
      const sectors = row.measuredLap?.sectors?.flatMap(sector => sector?.segments ?? []) ?? [];
      const segment = sectors.findLastIndex(value => value > 0 && value !== 2064);
      const { driver } = row;
      if (row.inPit || row.retired || segment < 0) continue;

      const segmentEnd = index => course.mini.length === sectors.length
        ? course.distance[course.mini[index]] : (index + 1) / sectors.length * course.length;
      const raw = segmentEnd(segment);
      const next = segment + 1 < sectors.length ? segmentEnd(segment + 1) : segmentEnd(0) + course.length;
      const past = previous.get(driver.number);
      const nominal = course.length / (limit(row.best || 105, 60, 240) * 1000);
      const previousPoint = past ? carDistance(past, at) : raw;

      let confirmed = raw;
      let speed = nominal;
      let confirmedAt = at;
      let from = raw;
      if (past && at - past.at < 8000) {
        const delta = wrap(raw - past.raw + course.length / 2, course.length) - course.length / 2;
        if (Math.abs(delta) <= course.length * .17) {
          confirmed = past.confirmed + delta;
          from = previousPoint;
          if (delta > 0) {
            const measured = delta / Math.max(450, at - past.confirmedAt);
            speed = limit((past.speed || nominal) * .55 + measured * .45, nominal * .35, nominal * 1.5);
          } else {
            speed = past.speed || nominal;
            confirmedAt = past.confirmedAt;
          }
        }
      }
      // Keep the estimate inside the next mini-sector and let confirmed corrections settle without a jump.
      const ceiling = Math.max(from, confirmed + Math.max(0, next - raw) * .84);
      if (stopped) {
        cars.set(driver.number, { driver, raw, from: previousPoint, confirmed: previousPoint,
          limit: previousPoint, speed: 0, at, confirmedAt });
      } else if (past && raw === past.raw && past.speed > 0) {
        cars.set(driver.number, { ...past, driver });
      } else {
        cars.set(driver.number, { driver, raw, from, confirmed,
          limit: ceiling, speed, at, confirmedAt });
      }
    }
    return cars;
  }

  function painter(canvas) {
    const context = canvas.getContext('2d');
    const background = document.createElement('canvas');
    const base = background.getContext('2d');
    let course;
    let layout;
    let project;
    let pixelRatio = 1;
    let zoom = 1, panX = 0, panY = 0;
    let sectorEnds;
    const pointers = new Map();
    let cars = new Map();
    let raf;

    function resize() {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height || !course || !base) return;
      pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(width * pixelRatio);
      const h = Math.round(height * pixelRatio);
      if (canvas.width !== w || background.width !== w) canvas.width = background.width = w;
      if (canvas.height !== h || background.height !== h) canvas.height = background.height = h;

      const [left, right, top, bottom] = course.bounds;
      const margin = width < 480 ? 44 : 76;
      const scale = zoom * Math.min((width - margin) / (right - left || 1), (height - margin) / (bottom - top || 1));
      const cx = width / 2 + panX;
      const cy = height / 2 + panY;
      project = ([x, y]) => [(x - (left + right) / 2) * scale + cx, (y - (top + bottom) / 2) * scale + cy];
      base.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      base.clearRect(0, 0, width, height);
      base.lineJoin = base.lineCap = 'round';
      base.beginPath();
      course.points.forEach((point, index) => {
        if (index === 0) base.moveTo(...project(point));
        else base.lineTo(...project(point));
      });
      base.closePath();
      for (const [color, thickness] of [['#101724', 18], ['#425c70', 13], ['#202c3a', 9], ['#859eb3', 2.5]]) {
        base.strokeStyle = color;
        base.lineWidth = thickness;
        base.stroke();
      }
      if (sectorEnds) {
        let from = 0;
        for (const [index, color] of ['#55d5b5', '#75a9ff', '#e9b46c'].entries()) {
          const to = sectorEnds[index];
          base.beginPath();
          base.moveTo(...project(trackPoint(course, from)));
          course.points.forEach((point, index) => {
            const distance = course.distance[index];
            if (distance > from && distance < to) base.lineTo(...project(point));
          });
          base.lineTo(...project(trackPoint(course, to)));
          base.strokeStyle = color;
          base.lineWidth = 2.5;
          base.stroke();
          from = to;
        }
      }
      const [sx, sy] = project(course.points[0]);
      const [nx, ny] = project(trackPoint(course, course.length * .009));
      base.save();
      base.translate(sx, sy);
      base.rotate(Math.atan2(ny - sy, nx - sx));
      for (let i = 0; i < 5; i++) {
        base.fillStyle = i % 2 ? '#19212e' : '#eff5fc';
        base.fillRect(-4, -10 + i * 4, 4, 4);
        base.fillStyle = i % 2 ? '#eff5fc' : '#19212e';
        base.fillRect(0, -10 + i * 4, 4, 4);
      }
      base.restore();
      base.font = '650 12px ui-monospace, monospace';
      base.textBaseline = 'middle';
      base.textAlign = 'center';
      for (const corner of course.corners) {
        const [x, y] = project(corner.point);
        const dx = x - cx;
        const dy = y - cy;
        const length = Math.hypot(dx, dy) || 1;
        base.fillStyle = '#6f8c9c';
        base.beginPath();
        base.arc(x, y, 2.8, 0, 2 * Math.PI);
        base.fill();
        const labelX = x + dx / length * 15;
        const labelY = y + dy / length * 15;
        base.strokeStyle = '#14212e';
        base.lineWidth = 3;
        base.strokeText(corner.label, labelX, labelY);
        base.fillStyle = '#dbe8f5';
        base.fillText(corner.label, labelX, labelY);
      }
      draw(performance.now());
    }

    function draw(at) {
      if (!project || !context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(background, 0, 0);
      context.save();
      context.scale(pixelRatio, pixelRatio);
      context.textBaseline = 'middle';
      context.textAlign = 'center';
      for (const car of cars.values()) {
        const [x, y] = project(trackPoint(course, carDistance(car, at)));
        const { driver } = car;
        const color = /^#[0-9a-f]{6}$/i.test(driver.color) ? driver.color : '#a2b2c4';
        context.beginPath();
        context.arc(x, y, 10, 0, 2 * Math.PI);
        context.fillStyle = '#101720';
        context.fill();
        context.strokeStyle = color;
        context.lineWidth = 2.5;
        context.stroke();
        context.font = '800 11px ui-monospace, monospace';
        context.fillStyle = '#f4f7fa';
        context.fillText(driver.number, x, y + .5);
      }
      context.restore();
    }

    function frame(at) {
      raf = undefined;
      draw(at);
      if (!document.hidden && !reduced.matches && [...cars.values()].some(car => car.speed && at - car.at < 4300)) {
        raf = requestAnimationFrame(frame);
      }
    }

    function zoomAt(factor, x = canvas.clientWidth / 2, y = canvas.clientHeight / 2) {
      const next = limit(zoom * factor, .65, 4);
      const ratio = next / zoom;
      panX += (x - canvas.clientWidth / 2 - panX) * (1 - ratio);
      panY += (y - canvas.clientHeight / 2 - panY) * (1 - ratio);
      zoom = next;
    }

    function zoomBy(action) {
      if (action === 'reset') {
        zoom = 1;
        panX = panY = 0;
      } else zoomAt(action === 'in' ? 1.25 : .8);
      resize();
    }

    const point = event => {
      const bounds = canvas.getBoundingClientRect();
      return [event.clientX - bounds.left, event.clientY - bounds.top];
    };
    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pointers.size >= 2) return;
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, point(event));
    });
    canvas.addEventListener('pointermove', event => {
      const previous = pointers.get(event.pointerId);
      if (!previous) return;
      const [x, y] = point(event);
      const [px, py] = previous;
      const other = [...pointers.values()].find(value => value !== previous);
      if (other) {
        const [ox, oy] = other;
        const before = Math.hypot(px - ox, py - oy);
        if (before > 0) zoomAt(Math.hypot(x - ox, y - oy) / before, (px + ox) / 2, (py + oy) / 2);
      }
      const divisor = other ? 2 : 1;
      panX += (x - px) / divisor;
      panY += (y - py) / divisor;
      pointers.set(event.pointerId, [x, y]);
      resize();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(event, event => pointers.delete(event.pointerId));
    }
    canvas.addEventListener('wheel', event => {
      if (!course || !event.deltaY) return;
      event.preventDefault();
      zoomAt(event.deltaY < 0 ? 1.13 : 1 / 1.13, ...point(event));
      resize();
    }, { passive: false });
    canvas.addEventListener('keydown', event => {
      const action = { '+': 'in', '=': 'in', '-': 'out', '0': 'reset' }[event.key];
      if (!action) return;
      event.preventDefault();
      zoomBy(action);
    });

    new ResizeObserver(resize).observe(canvas);
    reduced.addEventListener('change', () => draw(performance.now()));
    return {
      layout(next, sectorLengths) {
        if (next === layout) return;
        layout = next;
        course = next?.x?.length > 2 ? courseGeometry(next) : null;
        sectorEnds = null;
        const total = sectorLengths?.reduce((sum, value) => sum + value, 0);
        if (course && sectorLengths?.length === 3 && total > 0) {
          sectorEnds = [sectorLengths[0] / total * course.length, (total - sectorLengths[2]) / total * course.length, course.length];
        }
        cars.clear();
        project = undefined;
        zoomBy('reset');
      },
      zoom: zoomBy,
      drawPositions(packet) {
        if (!course) return;
        const paused = packet && (packet.status !== 'Started' || packet.flag === '5');
        cars = packet ? updateCars(packet.rows, course, cars, performance.now(), paused) : new Map();
        if (raf === undefined) raf = requestAnimationFrame(frame);
      },
    };
  }

  function follow(onUpdate) {
    let active;
    let pending;
    let timer;
    let failures = 0;
    let failed = false;
    let recovered = 0;
    let lastPacket;
    let published;
    let layout;
    let layoutKey;
    const geometries = new Map();

    async function json(path, signal) {
      const response = await fetch(new URL(path, source), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(5200)]), credentials: 'omit',
      });
      if (!response.ok) throw new Error('Live data unavailable');
      return response.json();
    }

    const matches = (packet, session) => Boolean(packet && Array.isArray(packet.rows) && packet.rows.length &&
      packet.rows.every(row => Number.isInteger(row?.driver?.number) && row.driver.number > 0) &&
      (packet.events == null || Array.isArray(packet.events)) && (packet.radio == null || Array.isArray(packet.radio)) &&
      Number.isFinite(packet.at) && packet.at > 0 && packet.at <= Date.now() + 4000 &&
      Math.abs(packet.startsAt - session.startsAt) <= 15 * 60_000 &&
      typeof packet.name === 'string' && packet.name.replace('Shootout', 'Qualifying') === session.name.replace('Shootout', 'Qualifying'));

    function publish() {
      const unavailable = !isFresh(lastPacket);
      if (published && published.packet === lastPacket && published.layout === layout && published.unavailable === unavailable && published.failed === failed) return;
      published = { packet: lastPacket, layout, unavailable, failed };
      onUpdate(lastPacket, layout, unavailable, failed);
    }

    async function poll() {
      const session = active;
      if (!session || pending || document.hidden) return;
      const controller = new AbortController();
      pending = controller;
      try {
        const packet = await json('live-race', controller.signal);
        if (!matches(packet, session)) throw new Error('Session mismatch or invalid data');
        if (controller.signal.aborted) return;
        failures = 0;
        const updated = !lastPacket || packet.at > lastPacket.at;
        if (updated) lastPacket = packet;
        if (!isFresh(lastPacket) && lastPacket.status === 'Started') {
          failed = true;
          recovered = 0;
        } else if (failed && updated && isFresh(lastPacket) && ++recovered >= 2) {
          failed = false;
        }
        publish();
        const { year, circuit } = lastPacket;
        const key = `${year}-${circuit}`;
        if (layoutKey !== key) {
          if (!geometries.has(key)) {
            const query = new URLSearchParams({ year, circuit });
            const course = await json('live-circuit?' + query, controller.signal).catch(() => null);
            if (course) geometries.set(key, course);
          }
          if (controller.signal.aborted) return;
          if (geometries.has(key)) {
            layout = geometries.get(key);
            layoutKey = key;
            publish();
          }
        }
      } catch {
        if (controller.signal.aborted) return;
        failures++;
        failed = true;
        recovered = 0;
        publish();
      } finally {
        if (pending === controller) {
          pending = null;
          timer = setTimeout(poll, Math.min(4500, 1000 + failures * 600));
        }
      }
    }

    function select(next) {
      if (next?.startsAt === active?.startsAt && next?.name === active?.name) return;
      pending?.abort();
      pending = null;
      clearTimeout(timer);
      active = next;
      failures = recovered = 0;
      failed = false;
      lastPacket = layout = layoutKey = published = undefined;
      if (next) poll();
    }

    select.refresh = () => {
      if (pending) return;
      clearTimeout(timer);
      poll();
    };
    return select;
  }

  window.F1_LIVE_POSITIONS = { painter, follow, isFresh };
})();
