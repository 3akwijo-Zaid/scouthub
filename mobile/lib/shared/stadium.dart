import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';
import 'package:flutter/services.dart';

import '../core/format.dart' as f;
import 'cut_out.dart';
import 'halftone.dart';
import 'services.dart';
import 'theme.dart';
import 'tilt.dart';
import 'widgets.dart';

/// A place on the pitch, in %. x: own goal to far goal, y: left to right.
typedef Slot = ({double x, double y, String role});

/// The eye of the spectator: behind the goal, high in the stand. [turn] moves it sideways, in points at the near line.
class Camera {
  const Camera(this.size, {this.turn = 0, this.zoom = 1, this.pan = Offset.zero});

  final Size size;
  final double turn, zoom;
  final Offset pan;

  static const _k = 0.62, _top = 104.0, _bottom = 44.0;

  double get _high => size.height - _top - _bottom;
  Offset get _middle => size.center(Offset.zero);

  ({Offset at, double scale}) project(double x, double y) {
    final t = x / 100, s = 1 / (1 + _k * t);
    final flat = Offset(size.width / 2 + ((y - 50) / 50 * size.width / 2 - turn) * s + turn / (1 + _k / 2), size.height - _bottom - _high * t * (1 + _k) * s);
    return (at: _middle + (flat - _middle) * zoom + pan, scale: s * zoom);
  }

  /// The point of the pitch seen at [p].
  ({double x, double y}) unproject(Offset p) {
    final flat = _middle + (p - pan - _middle) / zoom;
    final q = (size.height - _bottom - flat.dy) / _high;
    final t = q / (1 + _k - _k * q), s = 1 / (1 + _k * t);
    return (x: t * 100, y: 50 + ((flat.dx - size.width / 2 - turn / (1 + _k / 2)) / s + turn) / (size.width / 2) * 50);
  }
}

/// Lets the bench talk to the pitch while a finger carries somebody from one to the other.
class StadiumController {
  _StadiumState? _stage;

  /// Lights the nearest place under a point of the screen, and returns it.
  int? hover(Offset? global) => _stage?._hover(global == null ? null : _stage!._local(global));

  /// The next newcomer appears here, not in the tunnel.
  void enterAt(Offset global) => _stage?._entry = _stage!._camera.unproject(_stage!._local(global) + const Offset(0, 34));
}

/// The pitch at night. Players come out of the tunnel and run to their place; a finger picks one up and puts him elsewhere,
/// two fingers bring the camera closer, a push on the grass changes the formation, and leaning the phone walks along the stand.
class Stadium extends StatefulWidget {
  const Stadium({super.key, required this.slots, required this.lineup, required this.onMove, required this.onBench, required this.onTap, required this.onTurn, this.controller});

  final List<Slot> slots;

  /// Who stands on each place, in the same order.
  final List<Face?> lineup;

  final void Function(int from, int to) onMove;

  /// Carried off the pitch.
  final ValueChanged<int> onBench;
  final ValueChanged<int> onTap;

  /// 1 for the next formation, -1 for the one before.
  final ValueChanged<int> onTurn;
  final StadiumController? controller;

  @override
  State<Stadium> createState() => _StadiumState();
}

class _Body {
  _Body(this.x, this.y, {this.shown = 0, this.wait = 0});

  double x, y, shown, wait;
  double vx = 0, vy = 0, lift = 0;
}

class _StadiumState extends State<Stadium> with SingleTickerProviderStateMixin {
  final _frame = ValueNotifier(0);
  late final Ticker _ticker = createTicker(_step);
  final _bodies = <String, _Body>{};
  Camera _camera = const Camera(Size.zero);
  double _turn = 0, _turnSpeed = 0, _push = 0;
  double _zoom = 1, _zoomStart = 1;
  Offset _pan = Offset.zero;
  bool _pinching = false;
  int? _held, _lit;
  ({double x, double y})? _entry;
  double _time = 0;
  Duration _last = Duration.zero;

  String _key(int i) => widget.lineup[i] == null ? 'v$i' : 'p${widget.lineup[i]!.id ?? widget.lineup[i]!.name}';

  @override
  void initState() {
    super.initState();
    widget.controller?._stage = this;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_bodies.isEmpty) _cast(first: true);
    if (calm(context)) {
      _ticker.stop();
    } else if (!_ticker.isActive) {
      _last = Duration.zero;
      _ticker.start();
    }
  }

  @override
  void didUpdateWidget(Stadium old) {
    super.didUpdateWidget(old);
    widget.controller?._stage = this;
    _cast();
  }

  void _cast({bool first = false}) {
    final still = calm(context), keys = <String>{};
    for (final (i, slot) in widget.slots.indexed) {
      final key = _key(i);
      keys.add(key);
      final body = _bodies[key];
      if (body == null) {
        final from = widget.lineup[i] == null ? null : _entry;
        _bodies[key] = still || widget.lineup[i] == null
            ? _Body(slot.x, slot.y, shown: still ? 1 : 0)
            : _Body(from?.x ?? -24, from?.y ?? 50, shown: from == null ? 0 : 1, wait: first ? i * 0.055 : 0);
      } else if (still) {
        body
          ..x = slot.x
          ..y = slot.y;
      }
    }
    _entry = null;
    _bodies.removeWhere((key, _) => !keys.contains(key));
  }

  void _step(Duration elapsed) {
    final dt = _last == Duration.zero ? 0.016 : min(0.032, (elapsed - _last).inMicroseconds / 1e6);
    _last = elapsed;
    _time += dt;
    for (final (i, slot) in widget.slots.indexed) {
      final b = _bodies[_key(i)]!;
      b.lift += ((i == _held ? 1 : 0) - b.lift) * min(1, dt * 14);
      if (i == _held) continue;
      if (b.wait > 0) {
        b.wait -= dt;
        continue;
      }
      b
        ..vx += ((slot.x - b.x) * 52 - b.vx * 11.5) * dt
        ..vy += ((slot.y - b.y) * 52 - b.vy * 11.5) * dt
        ..x += b.vx * dt
        ..y += b.vy * dt
        ..shown = min(1, b.shown + dt * 4.5);
    }
    final lean = Services.of(context).tilt.value.dx * _camera.size.width * 0.34;
    _turnSpeed += ((_push + lean - _turn) * 60 - _turnSpeed * 13) * dt;
    _turn += _turnSpeed * dt;
    if (!_pinching && _zoom <= 1.02) {
      _zoom += (1 - _zoom) * min(1, dt * 9);
      _pan = Offset.lerp(_pan, Offset.zero, min(1, dt * 9))!;
    }
    _frame.value++;
  }

  Offset _local(Offset global) => (context.findRenderObject()! as RenderBox).globalToLocal(global);

  int? _nearest(Offset p) {
    final at = _camera.unproject(p);
    if (at.x < -6 || at.x > 112 || at.y < -14 || at.y > 114) return null;
    var best = 0, distance = double.infinity;
    for (final (i, s) in widget.slots.indexed) {
      final d = pow(s.x - at.x, 2) + pow(s.y - at.y, 2).toDouble();
      if (d < distance) (best, distance) = (i, d.toDouble());
    }
    return best;
  }

  int? _hover(Offset? p) {
    final next = p == null ? null : _nearest(p);
    if (next != _lit) {
      if (next != null) HapticFeedback.selectionClick();
      _lit = next;
      _frame.value++;
    }
    return next;
  }

  void _pick(int i) {
    HapticFeedback.mediumImpact();
    setState(() => _held = i);
  }

  void _carry(int i, Offset global) {
    // the player hangs a little above the finger, which would hide him
    final p = _local(global), at = _camera.unproject(p + const Offset(0, 34));
    _bodies[_key(i)]!
      ..x = at.x.clamp(-22, 112)
      ..y = at.y.clamp(-12, 112);
    _hover(p);
    _frame.value++;
  }

  void _release(int i, Offset global, Velocity velocity) {
    final p = _local(global), to = _nearest(p), v = velocity.pixelsPerSecond;
    // the spring that brings him to his place starts with the speed of the finger
    _bodies[_key(i)]!
      ..vx = (-v.dy / _camera.size.height * 100).clamp(-420, 420)
      ..vy = (v.dx / _camera.size.width * 100).clamp(-420, 420);
    setState(() => _held = null);
    _hover(null);
    HapticFeedback.lightImpact();
    if (to == null) {
      if (p.dy > _camera.size.height - 30) widget.onBench(i);
    } else if (to != i) {
      widget.onMove(i, to);
    }
  }

  void _scaleUpdate(ScaleUpdateDetails d) {
    if (d.pointerCount > 1) {
      _pinching = true;
      _zoom = (_zoomStart * d.scale).clamp(0.92, 2.6);
      _pan += d.focalPointDelta;
    } else if (_zoom > 1.02) {
      _pan += d.focalPointDelta;
    } else {
      _push -= d.focalPointDelta.dx * 1.3;
    }
    final free = _camera.size * ((_zoom - 1) / 2 + 0.05);
    _pan = Offset(_pan.dx.clamp(-free.width, free.width), _pan.dy.clamp(-free.height, free.height));
    _frame.value++;
  }

  void _scaleEnd(ScaleEndDetails d) {
    final speed = d.velocity.pixelsPerSecond.dx, zoomed = _pinching || _zoom > 1.02;
    _pinching = false;
    final pushed = _push;
    _push = 0;
    if (!zoomed && (speed.abs() > 420 || pushed.abs() > _camera.size.width * 0.28)) widget.onTurn(speed.abs() > 420 ? (speed < 0 ? 1 : -1) : (pushed > 0 ? 1 : -1));
  }

  @override
  void dispose() {
    if (widget.controller?._stage == this) widget.controller?._stage = null;
    _ticker.dispose();
    _frame.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final size = box.biggest;
      _camera = Camera(size, turn: _turn, zoom: _zoom, pan: _pan);
      final order = [for (var i = 0; i < widget.slots.length; i++) i]..sort((a, b) => a == _held ? 1 : b == _held ? -1 : widget.slots[b].x.compareTo(widget.slots[a].x));
      return ClipRect(
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onScaleStart: (_) => _zoomStart = _zoom,
          onScaleUpdate: _scaleUpdate,
          onScaleEnd: _scaleEnd,
          onDoubleTap: () => _zoom = _zoom > 1.02 ? 1 : 1.7,
          child: Stack(
            clipBehavior: Clip.none,
            children: [
              Positioned.fill(child: RepaintBoundary(child: CustomPaint(painter: _StadiumPainter(this, _frame)))),
              for (final i in order) _player(i, size),
            ],
          ),
        ),
      );
    },
  );

  static const _wide = 104.0, _tall = 118.0;

  Widget _player(int i, Size size) {
    final face = widget.lineup[i], role = f.role(widget.slots[i].role);
    return AnimatedBuilder(
      key: ValueKey(_key(i)),
      animation: _frame,
      child: Semantics(
        button: true,
        label: face == null ? 'Personne : $role' : '${face.name}, $role',
        hint: face == null ? null : 'Faites glisser pour le déplacer',
        excludeSemantics: true,
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: () => widget.onTap(i),
          onPanStart: face == null ? null : (_) => _pick(i),
          onPanUpdate: face == null ? null : (d) => _carry(i, d.globalPosition),
          onPanEnd: face == null ? null : (d) => _release(i, d.globalPosition, d.velocity),
          onPanCancel: face == null
              ? null
              : () {
                  if (_held == i) setState(() => _held = null);
                },
          child: face == null
              ? const Align(alignment: Alignment(0, 0.35), child: Opacity(opacity: 0.75, child: ShirtIcon(size: 46)))
              : Align(alignment: Alignment.bottomCenter, child: Padding(padding: const EdgeInsets.only(bottom: 8), child: CutOut(face: face, size: 98))),
        ),
      ),
      builder: (context, child) {
        _camera = Camera(size, turn: _turn, zoom: _zoom, pan: _pan);
        final b = _bodies[_key(i)];
        if (b == null) return const SizedBox.shrink();
        final p = _camera.project(b.x, b.y), scale = p.scale * (1 + b.lift * 0.28);
        // names stay readable at the far end
        final letters = max(11.5 / max(0.2, scale), 14.5);
        return Positioned(
          left: p.at.dx - _wide / 2, top: p.at.dy - _tall - b.lift * 26, width: _wide, height: _tall + 20,
          child: Opacity(
            opacity: b.shown.clamp(0, 1),
            child: Transform(
              alignment: const Alignment(0, 0.72),
              transform: Matrix4.identity()
                ..scaleByDouble(scale, scale, 1, 1)
                ..rotateZ((b.vy / 900).clamp(-0.14, 0.14)),
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned(left: 0, right: 0, top: 0, height: _tall, child: child!),
                  Positioned(
                    left: -30, right: -30, top: _tall + 7,
                    child: IgnorePointer(
                      child: Text(
                        face == null ? f.shortRole(widget.slots[i].role) : _surname(face.name),
                        textAlign: TextAlign.center, maxLines: 1, overflow: TextOverflow.ellipsis,
                        style: type(letters, weight: 820, width: 84, height: 1).copyWith(shadows: const [Shadow(color: Color(0xF0040E0A), blurRadius: 5), Shadow(color: Color(0xC0040E0A), blurRadius: 2)]),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }

  static String _surname(String name) => name.contains(' ') ? name.substring(name.indexOf(' ') + 1) : name;
}

/// Everything that does not move by itself: the stand, the grass, the lines, and the light at the feet of each player.
class _StadiumPainter extends CustomPainter {
  _StadiumPainter(this.stage, Listenable frame) : super(repaint: frame);

  final _StadiumState stage;

  static double _chance(num n) {
    final x = sin(n * 127.1) * 43758.5453;
    return x - x.floorToDouble();
  }

  static List<(double, double)> _box(double depth, double half, {required bool near}) {
    final a = near ? 0.0 : 100.0, b = near ? depth : 100 - depth;
    return [(a, 50 - half), (b, 50 - half), (b, 50 + half), (a, 50 + half)];
  }

  static List<(double, double)> _arc(double x, double from, double to) => [for (var i = 0; i <= 36; i++) (x + cos(from + (to - from) * i / 36) * 8.7, 50 + sin(from + (to - from) * i / 36) * 13.4)];

  static final _lines = [
    [(0.0, 0.0), (100.0, 0.0), (100.0, 100.0), (0.0, 100.0), (0.0, 0.0)],
    [(50.0, 0.0), (50.0, 100.0)],
    _arc(50, 0, 2 * pi),
    _box(15.7, 29.6, near: true), _box(15.7, 29.6, near: false), _box(5.2, 13.5, near: true), _box(5.2, 13.5, near: false),
    _arc(10.5, -0.92, 0.92), _arc(89.5, pi - 0.92, pi + 0.92),
  ];
  static const _crowd = [Color(0xFFEEF2F8), Night.accent, Night.muted, Color(0xFF5583E6), Color(0xFF187846)];

  /// The same people sit in the same seats at each frame.
  static final _seats = [
    for (var c = 0; c < _crowd.length; c++)
      [
        for (var row = 0; row < 13; row++)
          for (var seat = 0; seat < 84; seat++)
            if (_chance(row * 200 + seat) > 0.14 && (pow(_chance(row * 200 + seat + 7), 1.7) * _crowd.length).floor() == c)
              (x: seat / 84 + _chance(row * 200 + seat + 3) * 0.006, row: row + _chance(row * 200 + seat + 5) * 0.3),
      ],
  ];

  @override
  void paint(Canvas canvas, Size size) {
    final cam = stage._camera;
    if (cam.size != size || size.isEmpty) return;
    Offset at((double, double) p) => cam.project(p.$1, p.$2).at;
    Path path(List<(double, double)> points, {bool close = false}) => Path()..addPolygon([for (final p in points) at(p)], close);

    for (final side in const [0.08, 0.92]) {
      final centre = Offset(size.width * side, 0);
      canvas.drawRect(Offset.zero & size, Paint()..shader = RadialGradient(colors: [const Color(0xFFD6FFE8).withValues(alpha: 0.24), const Color(0x00D6FFE8)]).createShader(Rect.fromCircle(center: centre, radius: size.width * 0.62)));
    }

    final far = at((100, 50)).dy, wide = size.width * 1.5 * cam.zoom, left = size.width / 2 - wide / 2 - cam.turn * 0.22 + cam.pan.dx;
    for (final (c, seats) in _seats.indexed) {
      canvas.drawPoints(
        ui.PointMode.points,
        [
          for (final s in seats)
            Offset(left + s.x * wide, far - (12 + s.row * 6.4 + pow((s.x - 0.5) * 2, 2) * 20) * cam.zoom),
        ],
        Paint()
          ..color = _crowd[c].withValues(alpha: 0.34)
          ..strokeWidth = 2.9 * cam.zoom
          ..strokeCap = StrokeCap.round,
      );
    }
    for (var i = 0; i < 12; i++) {
      final phase = (stage._time / (3 + _chance(i + 80) * 6) + _chance(i + 90)) % 1;
      if (phase > 0.035) continue;
      final light = sin(phase / 0.035 * pi), p = Offset(left + (0.2 + _chance(i + 40) * 0.6) * wide, far - (18 + _chance(i + 60) * 72) * cam.zoom);
      canvas
        ..drawCircle(p, 11 * light, Paint()..color = const Color(0xFFE6FFF0).withValues(alpha: 0.35 * light)..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6))
        ..drawCircle(p, 2.4 * light, Paint()..color = Colors.white);
    }

    canvas.drawPath(
      path(const [(-14, -9), (108, -9), (108, 109), (-14, 109)], close: true),
      Paint()..shader = const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0xFF0A2A20), Color(0xFF11513A), Color(0xFF0C3727)], stops: [0.1, 0.45, 1]).createShader(Offset.zero & size),
    );
    final stripe = Paint()..color = Colors.white.withValues(alpha: 0.045);
    for (var i = 0; i < 6; i++) {
      final a = i * 100 / 6;
      canvas.drawPath(path([(a, 0), (a + 100 / 12, 0), (a + 100 / 12, 100), (a, 100)], close: true), stripe);
    }
    final chalk = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.5
      ..strokeJoin = StrokeJoin.round
      ..color = Colors.white.withValues(alpha: 0.5);
    for (final l in _lines) {
      canvas.drawPath(path(l), chalk);
    }
    final a = cam.project(100, 44.6), b = cam.project(100, 55.4), high = 42 * a.scale;
    canvas.drawPath(
      Path()
        ..moveTo(a.at.dx, a.at.dy)
        ..lineTo(a.at.dx, a.at.dy - high)
        ..lineTo(b.at.dx, b.at.dy - high)
        ..lineTo(b.at.dx, b.at.dy),
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2.6
        ..strokeJoin = StrokeJoin.round
        ..color = Colors.white,
    );

    final lit = stage._lit;
    if (lit != null) {
      final slot = stage.widget.slots[lit], p = cam.project(slot.x, slot.y), side = p.at.dx < size.width / 2 ? size.width * 0.1 : size.width * 0.9;
      final foot = Rect.fromCenter(center: p.at, width: 118 * p.scale, height: 36 * p.scale);
      canvas
        ..drawPath(
          Path()
            ..moveTo(side - 5, -30)
            ..lineTo(foot.left, p.at.dy)
            ..arcTo(foot, pi, -pi, false)
            ..lineTo(side + 5, -30)
            ..close(),
          Paint()..shader = LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [const Color(0x05EAFFF2), const Color(0xFFEAFFF2).withValues(alpha: 0.34)]).createShader(Rect.fromLTRB(0, 0, size.width, foot.bottom)),
        )
        ..drawOval(foot, Paint()..color = Night.accent.withValues(alpha: 0.35))
        ..drawOval(foot, chalk..color = Night.accent..strokeWidth = 3);
    }

    for (var i = 0; i < stage.widget.slots.length; i++) {
      final body = stage._bodies[stage._key(i)], face = stage.widget.lineup[i];
      if (body == null) continue;
      final p = cam.project(body.x, body.y), ring = Rect.fromCenter(center: p.at, width: (86 - body.lift * 26) * p.scale, height: (25 - body.lift * 8) * p.scale);
      canvas
        ..drawOval(ring, Paint()..color = const Color(0xFF050E0C).withValues(alpha: 0.5 * body.shown))
        ..drawOval(
          ring,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = (face == null ? 2 : 3.6) * p.scale
            ..color = (face == null ? Colors.white.withValues(alpha: 0.35) : Night.accent).withValues(alpha: (face == null ? 0.35 : 1) * body.shown),
        );
    }
    // the near grass melts into the page
    canvas.drawRect(Rect.fromLTWH(0, size.height - 46, size.width, 46), Paint()..shader = ui.Gradient.linear(Offset(0, size.height - 46), Offset(0, size.height), [const Color(0x000B1120), Night.bg]));
  }

  @override
  bool shouldRepaint(_StadiumPainter old) => old.stage != stage;
}
