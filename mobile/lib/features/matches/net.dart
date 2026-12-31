import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' show clampDouble;

import 'package:flutter/material.dart';

import '../../shared/ball.dart';

const _cols = 21, _rows = 23, _cell = 0.62;
const _flight = 0.62, _push = 0.44, _hold = 0.16, _depth = 2.5;

/// When the ball reaches the net, in seconds.
const impact = _flight;

typedef _Seen = ({double x, double y, double k});

class _Drop {
  _Drop(this.x, this.y, this.z, this.vx, this.vy, this.vz);

  double x, y, z, vx, vy, vz;
}

/// A ball that flies into the net, seen from behind the goal. The net is a sheet of threads tied to each other: the ball pushes
/// it, the threads pull back. Lengths are in ball radii.
class NetScene {
  NetScene([Random? chance]) : _chance = chance ?? Random() {
    for (var j = 0; j < _rows; j++) {
      for (var i = 0; i < _cols; i++) {
        _tie(i, j);
      }
    }
    _old.setAll(0, _p);
    for (var k = 0; k < 30; k++) {
      _relax(); // hangs before the ball comes
    }
    _old.setAll(0, _p);
  }

  final Random _chance;
  final _p = Float64List(_cols * _rows * 3), _old = Float64List(_cols * _rows * 3);
  final _drops = <_Drop>[];
  Turn _turn = ballAtRest;
  double time = 0, _x = -5, _y = 3, _z = -26, _late = 0;
  bool _burst = false;

  /// Where a knot is tied: the sheet leans back a little, like behind a real goal.
  void _tie(int i, int j) {
    final x = (i - (_cols - 1) / 2) * _cell, y = (j - (_rows - 1) / 2) * _cell, a = (j * _cols + i) * 3;
    _p[a] = x;
    _p[a + 1] = y;
    _p[a + 2] = -0.16 * y + 0.25 * sin(x * 0.5) * cos(y * 0.35);
  }

  void _place() {
    if (time < _flight) {
      final k = time / _flight;
      _x = -6.5 * pow(1 - k, 1.25);
      _y = 2.4 * (1 - k) - 2.1 * sin(pi * k);
      _z = -30 * (1 - k) - 1;
      return;
    }
    final push = clampDouble((time - _flight) / _push, 0, 1), gone = max(0.0, time - _flight - _push - _hold), back = clampDouble(gone / 0.55, 0, 1);
    final out = 1 - pow(1 - push, 3).toDouble();
    _z = -1 + (_depth + 1) * out - (_depth + 0.6) * back * back * (3 - 2 * back);
    _x = 0.28 * out;
    _y = -0.12 * sin(pi * push) + 6.5 * gone * gone; // then it drops behind the line
  }

  void _pull(int a, int c) {
    final dx = _p[c] - _p[a], dy = _p[c + 1] - _p[a + 1], dz = _p[c + 2] - _p[a + 2];
    final d = sqrt(dx * dx + dy * dy + dz * dz);
    if (d <= _cell) return;
    final k = 0.42 * (d - _cell) / d;
    _p[a] += dx * k;
    _p[a + 1] += dy * k;
    _p[a + 2] += dz * k;
    _p[c] -= dx * k;
    _p[c + 1] -= dy * k;
    _p[c + 2] -= dz * k;
  }

  void _relax() {
    for (var j = 0; j < _rows; j++) {
      for (var i = 0; i < _cols; i++) {
        final a = (j * _cols + i) * 3;
        if (i + 1 < _cols) _pull(a, a + 3);
        if (j + 1 < _rows) _pull(a, a + _cols * 3);
      }
    }
    for (var a = 0; a < _p.length; a += 3) {
      final dx = _p[a] - _x, dy = _p[a + 1] - _y, dz = _p[a + 2] - _z, d = sqrt(dx * dx + dy * dy + dz * dz);
      if (d >= 1.03 || d == 0) continue;
      final k = 1.03 / d;
      _p[a] = _x + dx * k;
      _p[a + 1] = _y + dy * k;
      _p[a + 2] = _z + dz * k;
    }
    for (var j = 0; j < _rows; j++) {
      for (var i = 0; i < _cols; i++) {
        if (i % (_cols - 1) == 0 || j % (_rows - 1) == 0) _tie(i, j);
      }
    }
  }

  /// One fixed step of 1/120 s.
  void _tick() {
    const dt = 1 / 120;
    final x = _x, y = _y, z = _z;
    time += dt;
    _place();
    final speed = sqrt(pow(_x - x, 2) + pow(_y - y, 2) + pow((_z - z) * 0.6, 2));
    _turn = turned(_turn, (-0.8, 0.55, 0.2), min(0.16, speed * 0.55) + 0.0012);
    for (var a = 0; a < _p.length; a++) {
      final v = (_p[a] - _old[a]) * 0.985;
      _old[a] = _p[a];
      _p[a] += v + (a % 3 == 1 ? 3 * dt * dt : 0);
    }
    for (var k = 0; k < 6; k++) {
      _relax();
    }
    if (!_burst && time >= _flight + 0.04) {
      _burst = true; // the net was wet: the shock throws the drops off
      for (var k = 0; k < 70; k++) {
        final a = _chance.nextDouble() * pi * 2, r = 0.9 + _chance.nextDouble() * 3.4, s = 2.4 + _chance.nextDouble() * 6;
        _drops.add(_Drop(_x + cos(a) * r, _y + sin(a) * r, 0.4, cos(a) * s * 0.7, sin(a) * s * 0.7 - 2, 3 + _chance.nextDouble() * 6));
      }
    }
    for (final d in _drops) {
      d.vy += 11 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
    }
  }

  /// Moves on by [dt] seconds of film; the impact plays slower.
  void step(double dt) {
    final slow = time > _flight && time < _flight + _push + _hold ? 0.62 : 1.0;
    _late = min(8, _late + dt * slow * 120);
    for (; _late >= 1; _late--) {
      _tick();
    }
  }

  /// Straight to the ball held in the net, for those who asked for less motion.
  void still() {
    while (time < _flight + _push + 0.1) {
      _tick();
    }
    _drops.clear();
  }

  void draw(Canvas canvas, Size size) {
    final w = size.width, h = size.height;
    const eye = 9.5, lean = 0.2;
    final zoom = max(w / 11.5, h / 10) * eye, cx = w * 0.42, cy = h * 0.4, cl = cos(lean), sl = sin(lean);
    // perspective from behind the goal, a little to the side
    _Seen see(double x, double y, double z) {
      final across = x * cl + z * sl, away = z * cl - x * sl, k = zoom / max(1.2, eye - away);
      return (x: cx + across * k, y: cy + y * k, k: k);
    }

    if (time < _flight) {
      for (var i = 9; i > 0; i--) {
        final k = max(0.0, time - i * 0.018) / _flight, s = see(-6.5 * pow(1 - k, 1.25).toDouble(), 2.4 * (1 - k) - 2.1 * sin(pi * k), -30 * (1 - k) - 1);
        canvas.drawCircle(Offset(s.x, s.y), s.k * (1 - i * 0.06), Paint()..color = Color.fromRGBO(214, 226, 255, 0.05 * (1 - i / 10)));
      }
    }
    final ball = see(_x, _y, _z), at = Offset(ball.x, ball.y);
    drawBall(canvas, at, ball.k, _turn);

    final knots = [for (var a = 0; a < _p.length; a += 3) see(_p[a], _p[a + 1], _p[a + 2])];
    final frame = (Offset.zero & size).inflate(30);
    void threads(Offset shift, Color Function(double z) colour, double width, {Rect? only}) {
      final brush = Paint()
        ..style = PaintingStyle.stroke
        ..strokeCap = StrokeCap.round;
      void line(int first, int step, int count) {
        for (var n = 0; n < count - 1; n++) {
          final ia = first + n * step, ib = ia + step, a = knots[ia], b = knots[ib];
          final box = Rect.fromPoints(Offset(a.x, a.y), Offset(b.x, b.y)).inflate(1);
          if (!box.overlaps(only ?? frame)) continue; // most of the net is out of a phone
          final before = knots[n == 0 ? ia : ia - step], after = knots[n == count - 2 ? ib : ib + step];
          canvas.drawPath(
            Path()
              ..moveTo(a.x + shift.dx, a.y + shift.dy)
              ..cubicTo(
                a.x + (b.x - before.x) / 6 + shift.dx, a.y + (b.y - before.y) / 6 + shift.dy,
                b.x - (after.x - a.x) / 6 + shift.dx, b.y - (after.y - a.y) / 6 + shift.dy, b.x + shift.dx, b.y + shift.dy,
              ),
            brush
              ..color = colour(_p[ia * 3 + 2])
              ..strokeWidth = max(0.8, a.k * width),
          );
        }
      }

      for (var j = 0; j < _rows; j++) {
        line(j * _cols, 1, _cols);
      }
      for (var i = 0; i < _cols; i++) {
        line(i, _cols, _rows);
      }
    }

    if (time > _flight - 0.03) {
      // shadow of the threads on the leather
      final round = Rect.fromCircle(center: at, radius: ball.k * 0.995);
      canvas
        ..save()
        ..clipPath(Path()..addOval(round));
      threads(Offset(ball.k * 0.05, ball.k * 0.075), (_) => const Color(0x4D0A122C), 0.05, only: round);
      canvas.restore();
    }
    // once the ball has dropped, the threads fade in front of the scorer's face
    final calm = 1 - 0.45 * clampDouble((time - _flight - _push - _hold) / 0.8, 0, 1);
    threads(Offset.zero, (z) => Color.fromRGBO(236, 242, 255, (0.2 + 0.72 * clampDouble((z + 0.9) / 2.6, 0, 1)) * calm), 0.04);
    for (final d in _drops) {
      if (d.z >= 9) continue;
      final s = see(d.x, d.y, d.z);
      if (s.y < h + 20) canvas.drawCircle(Offset(s.x, s.y), s.k * 0.028, Paint()..color = const Color(0xCCE2ECFF));
    }
  }
}
