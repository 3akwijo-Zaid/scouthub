import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

import 'services.dart';
import 'theme.dart';
import 'tilt.dart';

/// The ground of the app: a pitch at night. It slides when the phone leans, and a stadium light follows the finger.
class Ground extends StatefulWidget {
  const Ground({super.key, required this.child});

  final Widget child;

  @override
  State<Ground> createState() => _GroundState();
}

class _GroundState extends State<Ground> with SingleTickerProviderStateMixin {
  final _light = ValueNotifier<Offset?>(null);
  Offset? _goal;
  late final Ticker _ticker = createTicker(_step);

  void _step(Duration _) {
    final goal = _goal!;
    final now = _light.value ?? goal;
    final next = Offset.lerp(now, goal, 0.12)!;
    _light.value = next;
    if ((goal - next).distanceSquared < 0.5) _ticker.stop();
  }

  void _follow(PointerEvent e) {
    _goal = e.localPosition;
    if (!_ticker.isActive && !calm(context)) _ticker.start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _light.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: _follow,
    onPointerMove: _follow,
    child: Stack(
      fit: StackFit.expand,
      children: [
        RepaintBoundary(child: CustomPaint(painter: _GroundPainter(_light, Services.of(context).tilt))),
        widget.child,
      ],
    ),
  );
}

class _GroundPainter extends CustomPainter {
  _GroundPainter(this.light, this.tilt) : super(repaint: Listenable.merge([light, tilt]));

  final ValueNotifier<Offset?> light;
  final Tilt tilt;

  static const _angle = -13 * pi / 180;

  /// Half a pitch and a bit more, 1000 wide.
  static final Path _markings = Path()
    ..addRect(const Rect.fromLTWH(0, 0, 1000, 1500))
    ..moveTo(0, 750)
    ..lineTo(1000, 750)
    ..addOval(Rect.fromCircle(center: const Offset(500, 750), radius: 150))
    ..addRect(const Rect.fromLTWH(240, 0, 520, 240))
    ..addRect(const Rect.fromLTWH(370, 0, 260, 90))
    ..addRect(const Rect.fromLTWH(240, 1260, 520, 240))
    ..addRect(const Rect.fromLTWH(370, 1410, 260, 90))
    ..addArc(Rect.fromCircle(center: const Offset(500, 170), radius: 130), 0.55, pi - 1.1)
    ..addArc(Rect.fromCircle(center: const Offset(500, 1330), radius: 130), pi + 0.55, pi - 1.1);

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = Night.bg);
    final at = light.value ?? Offset(size.width * 0.82, size.height * 0.08);
    final shift = Offset(tilt.value.dx * 22, tilt.value.dy * 22);
    canvas
      ..save()
      ..clipRect(Offset.zero & size)
      ..drawRect(
        Offset.zero & size,
        Paint()..shader = RadialGradient(colors: [Night.accent.withValues(alpha: 0.17), Night.accent.withValues(alpha: 0)]).createShader(Rect.fromCircle(center: at, radius: 260)),
      )
      ..translate(size.width / 2 + shift.dx, size.height / 2 + shift.dy)
      ..rotate(_angle);

    final reach = size.longestSide;
    final stripe = Paint()..color = Night.line.withValues(alpha: 0.045);
    for (var x = -reach; x < reach; x += 168) {
      canvas.drawRect(Rect.fromLTWH(x, -reach, 84, reach * 2), stripe);
    }

    final scale = size.width * 1.35 / 1000;
    canvas
      ..scale(scale)
      ..translate(-420, -520);
    // the light, seen from the drawing: undo the slide, the rotation and the scale
    final p = at - Offset(size.width / 2, size.height / 2) - shift;
    final local = Offset(p.dx * cos(_angle) + p.dy * sin(_angle), -p.dx * sin(_angle) + p.dy * cos(_angle)) / scale + const Offset(420, 520);
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.6 / scale;
    canvas
      ..drawPath(_markings, stroke..color = Night.line.withValues(alpha: 0.16))
      ..drawPath(
        _markings,
        stroke
          ..color = Colors.black
          ..shader = RadialGradient(colors: [Night.accent.withValues(alpha: 0.75), Night.accent.withValues(alpha: 0)]).createShader(Rect.fromCircle(center: local, radius: 210 / scale)),
      )
      ..restore();
  }

  @override
  bool shouldRepaint(_GroundPainter old) => old.light != light || old.tilt != tilt;
}
