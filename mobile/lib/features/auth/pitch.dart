import 'dart:math';
import 'dart:ui' show clampDouble;

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../../shared/ball.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';

/// A move from the back to the box, in parts of the pitch: the goal attacked is at the top.
const _move = [Offset(0.5, 0.55), Offset(0.2, 0.68), Offset(0.4, 0.5), Offset(0.78, 0.6), Offset(0.84, 0.36), Offset(0.6, 0.34)];
const _left = 0.36, _right = 0.64;

/// A pitch seen from above and one ball. It drops on the spot, the lines run out from it, then it plays on its own until a finger
/// takes it. Lengths in points.
class PitchScene {
  Size size = Size.zero;
  double time = 0, _z = 7, _vz = 0, _landed = -1, _free = 0, _out = 0, _rest = 0, _net = 0;
  Offset at = Offset.zero, _v = Offset.zero;
  Offset? hand;
  int goals = 0, _step = 0;
  bool _mine = false;
  Turn _turn = ballAtRest;
  final _trail = <Offset>[], _marks = <(Offset, double)>[];

  /// Told when the ball goes in, and when it was the reader who scored.
  void Function(bool mine)? onGoal;

  double get r => clampDouble(size.shortestSide * 0.1, 22, 40);
  Rect get _field => Rect.fromLTRB(size.width * 0.07, size.height * 0.2, size.width * 0.93, size.height * 1.12);
  Offset _spot(Offset p) => Offset(_field.left + p.dx * _field.width, _field.top + p.dy * _field.height);

  void fit(Size next) {
    if (next == size) return;
    size = next;
    at = _spot(const Offset(0.5, 0.42));
    _trail.clear();
  }

  /// A shot towards a point.
  void kick(Offset to, {double speed = 1, bool mine = true}) {
    if (_landed < 0 || _out > 0) return;
    _mine = mine;
    final way = (to - at).distance < r ? _spot(const Offset(0.5, 0)) - at : to - at; // on the ball itself: at the goal
    _v = way / max(1, way.distance) * (760 + size.height) * speed;
    _vz = 1.6;
    _free = 1.4;
    hand = null;
    _touch();
  }

  void _touch() {
    _marks.add((at, time));
    if (_marks.length > 8) _marks.removeAt(0);
  }

  void step(double dt) {
    if (size.isEmpty) return;
    final n = max(1, (dt / 0.008).round());
    for (var i = 0; i < n; i++) {
      _tick(dt / n);
    }
  }

  void _tick(double dt) {
    time += dt;
    _net *= 1 - 3.2 * dt;
    if (_z > 0 || _vz > 0) {
      _vz -= 15 * dt;
      _z += _vz * dt;
      if (_z <= 0) {
        _z = 0;
        if (_landed < 0) {
          _landed = time;
          _touch();
        }
        _vz = _vz < -1.4 ? -_vz * 0.52 : 0;
      }
    }
    if (_landed < 0) return;
    if (_out > 0) {
      _out -= dt;
      _v *= 1 - 7 * dt;
      _go(dt);
      if (_out <= 0) {
        // a new ball drops on the spot
        at = _spot(const Offset(0.5, 0.42));
        _v = Offset.zero;
        _z = 7;
        _vz = 0;
        _step = 0;
        _rest = 0.7;
        _trail.clear();
      }
      return;
    }
    Offset? goal;
    if (_free > 0) {
      _free -= dt;
    } else if (hand != null) {
      goal = hand;
    } else if (time - _landed > 1.5) {
      goal = _spot(_move[_step]);
      if ((goal - at).distance < r * 0.5 && (_rest -= dt) <= 0) {
        _rest = 0.16;
        _touch();
        if (_step == _move.length - 1) {
          _step = 0;
          kick(_spot(const Offset(0.46, 0)), speed: 0.85, mine: false);
        } else {
          _step++;
        }
        goal = null;
      }
    }
    if (goal != null) {
      final d = goal - at, far = max(1.0, d.distance);
      final want = d / far * min(size.height * (hand == null ? 1.2 : 3.2), far * (hand == null ? 5.2 : 10));
      _v += (want - _v) * min(1, 7 * dt);
    } else {
      _v *= 1 - 0.75 * dt;
    }
    _go(dt);
    _walls();
    if (_trail.isEmpty || (_trail.last - at).distance > 6) {
      _trail.add(at);
      if (_trail.length > 60) _trail.removeAt(0);
    }
  }

  void _go(double dt) {
    final d = _v * dt;
    at += d;
    _turn = rolled(_turn, d.dx, d.dy, r);
  }

  void _walls() {
    final f = _field, a = f.left + _left * f.width, b = f.left + _right * f.width, near = r * 0.6;
    for (final x in [a, b]) {
      final d = at - Offset(x, f.top), far = d.distance;
      if (far >= near || far == 0) continue;
      final n = d / far, into = _v.dx * n.dx + _v.dy * n.dy;
      at = Offset(x, f.top) + n * near;
      if (into < 0) {
        _v -= n * (1.75 * into); // the post
        _net = max(_net, 0.35);
        _free = 1;
        HapticFeedback.mediumImpact();
      }
    }
    if (f.top - at.dy > near * 0.55 && at.dx > a && at.dx < b) {
      if (_mine) goals++;
      _net = 1;
      _out = 1.5;
      _v = Offset(_v.dx * 0.4, _v.dy * 0.5);
      hand = null;
      onGoal?.call(_mine);
      return;
    }
    final side = r + 4;
    if (at.dx < side || at.dx > size.width - side) {
      at = Offset(clampDouble(at.dx, side, size.width - side), at.dy);
      _v = Offset(-_v.dx * 0.75, _v.dy);
    }
    final top = at.dx > a && at.dx < b ? -9999.0 : f.top * 0.55 + r * 0.4;
    if (at.dy < top || at.dy > size.height - side) {
      at = Offset(at.dx, clampDouble(at.dy, top, size.height - side));
      _v = Offset(_v.dx, -_v.dy * 0.75);
    }
  }

  /// The finished drawing, for those who asked for less motion.
  void still() {
    _z = 0;
    _landed = 0;
    time = 9;
  }

  void draw(Canvas canvas) {
    if (size.isEmpty) return;
    final f = _field, age = _landed < 0 ? 0.0 : time - _landed, spot = _spot(const Offset(0.5, 0.5));
    if (_landed >= 0) {
      final light = Rect.fromCircle(center: at, radius: r * 7);
      canvas.drawRect(light, Paint()..shader = RadialGradient(colors: [Night.accent.withValues(alpha: 0.22), Night.accent.withValues(alpha: 0)]).createShader(light));
    }
    // the lines run out from the centre, one after the other
    final chalk = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2
      ..strokeCap = StrokeCap.round
      ..color = const Color(0x9EE2EAFF);
    void line(double wait, Path path) {
      final k = clampDouble((age - wait) / 0.9, 0, 1);
      if (k <= 0) return;
      final e = 1 - pow(1 - k, 3).toDouble();
      for (final m in path.computeMetrics()) {
        canvas.drawPath(m.extractPath(0, m.length * e), chalk);
      }
    }

    final ring = f.width * 0.17, corner = Radius.circular(r * 0.3);
    line(0, Path()..addArc(Rect.fromCircle(center: spot, radius: ring), -pi / 2, 2 * pi - 0.001));
    for (final s in const [-1.0, 1.0]) {
      final x = f.center.dx + s * f.width / 2;
      line(0.12, Path()..moveTo(spot.dx + s * ring, spot.dy)..lineTo(x, spot.dy));
      line(0.4, Path()..moveTo(x, spot.dy)..lineTo(x, f.top + corner.y)..quadraticBezierTo(x, f.top, x - s * corner.x, f.top)..lineTo(f.center.dx, f.top));
      line(0.4, Path()..moveTo(x, spot.dy)..lineTo(x, f.bottom));
    }
    void area(double half, double deep, double wait) =>
        line(wait, Path()..addRRect(RRect.fromRectAndCorners(Rect.fromLTRB(f.center.dx - half * f.width, f.top, f.center.dx + half * f.width, f.top + deep * f.height), bottomLeft: corner, bottomRight: corner)));
    area(0.32, 0.2, 0.75);
    area(0.2, 0.09, 0.95);
    // the penalty arc runs from one side of the box edge to the other, so it meets the box
    final delta = 0.055 * f.height;
    if (delta < ring) {
      final a = asin(delta / ring), sweep = pi - 2 * a;
      line(1.15, Path()..addArc(Rect.fromCircle(center: Offset(f.center.dx, f.top + 0.115 * f.height), radius: ring), a, sweep));
      line(1.15, Path()..addArc(Rect.fromCircle(center: Offset(f.center.dx, f.bottom - 0.115 * f.height), radius: ring), pi + a, sweep));
    }
    _goal(canvas, f, clampDouble((age - 1) / 0.6, 0, 1));

    for (var i = 1; i < _trail.length; i++) {
      final k = i / _trail.length;
      canvas.drawLine(
        _trail[i - 1], _trail[i],
        Paint()
          ..strokeCap = StrokeCap.round
          ..strokeWidth = r * 0.22 * k
          ..color = Night.accent.withValues(alpha: 0.6 * k * k),
      );
    }
    for (final (where, t) in _marks) {
      final k = (time - t) / 0.9;
      if (k > 1) continue;
      canvas.drawCircle(
        where, r * (0.7 + 1.6 * k),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 3 * (1 - k)
          ..color = Night.accent.withValues(alpha: 0.7 * (1 - k)),
      );
    }
    final off = r * (0.16 + _z * 0.6), shade = Rect.fromCircle(center: at + Offset(off, off * 1.15), radius: r * (1.12 + _z * 0.2));
    canvas.drawOval(shade, Paint()..shader = RadialGradient(colors: [Colors.black.withValues(alpha: 0.6 / (1 + _z * 0.6)), Colors.transparent]).createShader(shade));
    drawBall(canvas, at, r * (1 + _z * 0.17), _turn);
  }

  /// The net from above. It swells when the ball goes in.
  void _goal(Canvas canvas, Rect f, double shown) {
    if (shown == 0) return;
    final a = f.left + _left * f.width, wide = (_right - _left) * f.width, deep = f.top * 0.5;
    Offset put(double u, double v) => Offset(a + wide * u, f.top - deep * v * shown - _net * deep * 0.7 * sin(pi * u) * v * (0.75 + 0.25 * sin(time * 26)));
    final thread = Paint()
      ..style = PaintingStyle.stroke
      ..color = const Color(0x57E2EAFF);
    for (var i = 0; i <= 12; i++) {
      canvas.drawPath(Path()..addPolygon([for (var j = 0; j <= 5; j++) put(i / 12, j / 5)], false), thread);
    }
    for (var j = 1; j <= 5; j++) {
      canvas.drawPath(Path()..addPolygon([for (var i = 0; i <= 12; i++) put(i / 12, j / 5)], false), thread);
    }
    final white = Paint()
      ..color = Colors.white
      ..strokeWidth = 3;
    canvas
      ..drawLine(Offset(a, f.top), Offset(a + wide, f.top), white)
      ..drawCircle(Offset(a, f.top), 4, white)
      ..drawCircle(Offset(a + wide, f.top), 4, white);
  }
}

/// The pitch of the sign-in page: the ball follows the finger, and flies where it is thrown.
class BallPitch extends StatefulWidget {
  const BallPitch({super.key, required this.height, required this.builder});

  final double height;

  /// What is written over the pitch, given the goals of the reader.
  final Widget Function(BuildContext context, int goals) builder;

  @override
  State<BallPitch> createState() => _BallPitchState();
}

class _BallPitchState extends State<BallPitch> with SingleTickerProviderStateMixin {
  final _scene = PitchScene(), _frame = ValueNotifier(0);
  late final Ticker _ticker = createTicker(_tick);
  Duration _last = Duration.zero;

  @override
  void initState() {
    super.initState();
    _scene.onGoal = (mine) {
      HapticFeedback.heavyImpact();
      if (!mine) return;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) setState(() {});
      });
    };
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (calm(context)) {
      _ticker.stop();
      _scene.still();
    } else if (!_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  void _tick(Duration t) {
    _scene.step(min(0.05, (t - _last).inMicroseconds / 1e6));
    _last = t;
    _frame.value++;
  }

  @override
  void dispose() {
    _ticker.dispose();
    _frame.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
    height: widget.height,
    child: RawGestureDetector(
      behavior: HitTestBehavior.opaque,
      excludeFromSemantics: true,
      // the finger belongs to the ball here, not to the scrolling page
      gestures: {
        _Finger: GestureRecognizerFactoryWithHandlers<_Finger>(_Finger.new, (finger) {
          finger
            ..onStart = ((e) => _scene.hand = e.localPosition)
            ..onUpdate = ((e) => _scene.hand = e.localPosition)
            ..onEnd = (e) {
              final v = e.velocity.pixelsPerSecond, from = _scene.hand ?? _scene.at;
              _scene.hand = null;
              if (v.distance > 250) {
                _scene.kick(_scene.at + v, speed: clampDouble(v.distance / 1600, 0.45, 1.25));
              } else {
                _scene.kick(from);
              }
            };
        }),
      },
      child: Stack(
        fit: StackFit.expand,
        children: [
          RepaintBoundary(child: CustomPaint(painter: _PitchPainter(_scene, _frame))),
          IgnorePointer(child: widget.builder(context, _scene.goals)),
        ],
      ),
    ),
  );
}

class _Finger extends PanGestureRecognizer {
  @override
  void addAllowedPointer(PointerDownEvent event) {
    super.addAllowedPointer(event);
    resolve(GestureDisposition.accepted);
  }
}

class _PitchPainter extends CustomPainter {
  _PitchPainter(this.scene, Listenable frame) : super(repaint: frame);

  final PitchScene scene;

  @override
  void paint(Canvas canvas, Size size) {
    scene.fit(size);
    canvas
      ..save()
      ..clipRect(Offset.zero & size);
    scene.draw(canvas);
    canvas.restore();
  }

  @override
  bool shouldRepaint(_PitchPainter old) => old.scene != scene;
}
