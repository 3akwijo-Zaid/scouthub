import 'dart:math';

import 'package:flutter/material.dart';

/// A football drawn by hand: the 32 panels of a real one, turned in three dimensions. No picture is loaded.
typedef Vec = (double, double, double);

/// Rows of the rotation matrix.
typedef Turn = (Vec, Vec, Vec);

double _dot(Vec a, Vec b) => a.$1 * b.$1 + a.$2 * b.$2 + a.$3 * b.$3;

Vec _unit(Vec v) {
  final n = sqrt(_dot(v, v));
  return (v.$1 / n, v.$2 / n, v.$3 / n);
}

Vec _third(Vec a, Vec b) => _unit(((2 * a.$1 + b.$1) / 3, (2 * a.$2 + b.$2) / 3, (2 * a.$3 + b.$3) / 3));

final _phi = (1 + sqrt(5)) / 2;

/// The twelve black panels sit on the corners of an icosahedron.
final List<Vec> _centres = [
  for (final a in const [-1.0, 1.0])
    for (final b in [-_phi, _phi]) ...[_unit((0, a, b)), _unit((a, b, 0)), _unit((b, 0, a))],
];

List<Vec> _near(Vec a) => [for (final b in _centres) if (b != a && _dot(a, b) > 0.4) b];

/// Points between two corners, on the surface.
List<Vec> _arc(Vec a, Vec b, int n) => [
  for (var i = 0; i < n; i++) _unit((a.$1 + (b.$1 - a.$1) * i / n, a.$2 + (b.$2 - a.$2) * i / n, a.$3 + (b.$3 - a.$3) * i / n)),
];

/// Outline of each black panel, corners in order around its centre.
final List<(Vec, List<Vec>)> _panels = [for (final c in _centres) (c, _outline(c))];

List<Vec> _outline(Vec c) {
  final corners = [for (final n in _near(c)) _third(c, n)], d = _dot(corners.first, c);
  final u = _unit((corners.first.$1 - c.$1 * d, corners.first.$2 - c.$2 * d, corners.first.$3 - c.$3 * d));
  final v = (c.$2 * u.$3 - c.$3 * u.$2, c.$3 * u.$1 - c.$1 * u.$3, c.$1 * u.$2 - c.$2 * u.$1);
  double angle(Vec p) => atan2(_dot(p, v), _dot(p, u));
  corners.sort((p, q) => angle(p).compareTo(angle(q)));
  return [for (var i = 0; i < 5; i++) ..._arc(corners[i], corners[(i + 1) % 5], 4)];
}

/// Seams between two white panels.
final List<List<Vec>> _seams = [
  for (final (i, a) in _centres.indexed)
    for (final b in _near(a))
      if (_centres.indexOf(b) > i) [..._arc(_third(a, b), _third(b, a), 5), _third(b, a)],
];

final Turn ballAtRest = (_unit((0.86, 0.1, 0.5)), _unit((-0.28, 0.91, 0.3)), _unit((-0.42, -0.4, 0.81)));

/// Turns the ball by [angle] around an axis of the screen (x right, y down, z towards the reader).
Turn turned(Turn m, Vec axis, double angle) {
  if (angle == 0) return m;
  final (x, y, z) = _unit(axis);
  final c = cos(angle), s = sin(angle), k = 1 - c;
  final rows = [(c + x * x * k, x * y * k - z * s, x * z * k + y * s), (y * x * k + z * s, c + y * y * k, y * z * k - x * s)];
  Vec times(Vec row) => (
    _dot(row, (m.$1.$1, m.$2.$1, m.$3.$1)),
    _dot(row, (m.$1.$2, m.$2.$2, m.$3.$2)),
    _dot(row, (m.$1.$3, m.$2.$3, m.$3.$3)),
  );
  // rounding adds up over thousands of frames: the rows are made square again
  final a = _unit(times(rows[0])), raw = times(rows[1]), d = _dot(a, raw);
  final b = _unit((raw.$1 - a.$1 * d, raw.$2 - a.$2 * d, raw.$3 - a.$3 * d));
  return (a, b, (a.$2 * b.$3 - a.$3 * b.$2, a.$3 * b.$1 - a.$1 * b.$3, a.$1 * b.$2 - a.$2 * b.$1));
}

/// Rolls without slipping over a floor seen from above.
Turn rolled(Turn m, double dx, double dy, double radius) {
  final d = sqrt(dx * dx + dy * dy);
  return d < 1e-6 ? m : turned(m, (-dy, dx, 0), d / radius);
}

void drawBall(Canvas canvas, Offset at, double r, Turn m) {
  Vec put(Vec p) => (_dot(m.$1, p), _dot(m.$2, p), _dot(m.$3, p));
  final box = Rect.fromCircle(center: Offset.zero, radius: r);
  canvas
    ..save()
    ..translate(at.dx, at.dy)
    ..clipPath(Path()..addOval(box))
    ..drawRect(
      box,
      Paint()
        ..shader = const RadialGradient(center: Alignment(-0.3, -0.36), radius: 0.62, colors: [Colors.white, Color(0xFFEEF2FB), Color(0xFFB9C4DE), Color(0xFF7F8DB3)], stops: [0, 0.45, 0.8, 1])
            .createShader(box),
    );
  final line = Paint()
    ..style = PaintingStyle.stroke
    ..strokeCap = StrokeCap.round
    ..strokeJoin = StrokeJoin.round;
  for (final seam in _seams) {
    final points = [for (final p in seam) put(p)];
    if (points[2].$3 < -0.05) continue;
    canvas.drawPath(
      Path()..addPolygon([for (final p in points) Offset(p.$1 * r, p.$2 * r)], false),
      line
        ..color = Color.fromRGBO(60, 74, 112, 0.22 + 0.4 * max(0, points[2].$3))
        ..strokeWidth = max(0.6, r * 0.026),
    );
  }
  for (final (centre, outline) in _panels) {
    if (put(centre).$3 < -0.42) continue;
    final path = Path()
      ..addPolygon([
        for (final q in outline)
          if (put(q) case final p) p.$3 >= 0 ? Offset(p.$1 * r, p.$2 * r) : Offset(p.$1, p.$2) / max(1e-6, sqrt(p.$1 * p.$1 + p.$2 * p.$2)) * r, // past the edge: it follows the rim
      ], true);
    canvas
      ..drawPath(path, Paint()..color = const Color(0xFF10172C))
      ..drawPath(
        path,
        line
          ..color = const Color(0x59A0B0DC)
          ..strokeWidth = max(0.5, r * 0.018),
      );
  }
  // the light falls from the top left, over the black panels too
  canvas
    ..drawRect(
      box,
      Paint()
        ..shader = const RadialGradient(center: Alignment(-0.2, -0.24), radius: 0.64, colors: [Color(0x33FFFFFF), Color(0x00FFFFFF), Color(0x29080E24), Color(0xAD080E24)], stops: [0, 0.4, 0.74, 1])
            .createShader(box),
    )
    ..restore();
}

/// The ball as an icon.
class BallIcon extends StatelessWidget {
  const BallIcon({super.key, this.size = 18});

  final double size;

  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: const _BallPainter()));
}

class _BallPainter extends CustomPainter {
  const _BallPainter();

  @override
  void paint(Canvas canvas, Size size) => drawBall(canvas, size.center(Offset.zero), size.shortestSide / 2, ballAtRest);

  @override
  bool shouldRepaint(_BallPainter old) => false;
}

/// A small football boot icon (for assists), drawn in code.
void drawShoe(Canvas canvas, Offset at, double size, {Color color = const Color(0xFFEEF2F8)}) {
  final s = size / 24;
  canvas.save();
  canvas.translate(at.dx - size / 2, at.dy - size / 2);
  final paint = Paint()..color = color..style = PaintingStyle.fill;

  // boot silhouette: raised heel, sloped instep, rounded toe
  final path = Path()
    ..moveTo(2.7 * s, 15.3 * s)
    ..cubicTo(2.7 * s, 13.9 * s, 3.6 * s, 12.9 * s, 5.1 * s, 12.4 * s)
    ..lineTo(8.7 * s, 11.1 * s)
    ..lineTo(10.3 * s, 7.2 * s)
    ..cubicTo(10.8 * s, 6.1 * s, 11.8 * s, 5.6 * s, 12.9 * s, 5.9 * s)
    ..lineTo(14.2 * s, 6.3 * s)
    ..cubicTo(15.1 * s, 6.6 * s, 15.7 * s, 7.3 * s, 16.0 * s, 8.2 * s)
    ..lineTo(17.4 * s, 11.4 * s)
    ..lineTo(19.6 * s, 11.8 * s)
    ..cubicTo(21.1 * s, 12.2 * s, 22.1 * s, 13.4 * s, 22.2 * s, 14.8 * s)
    ..lineTo(22.2 * s, 15.7 * s)
    ..cubicTo(22.2 * s, 16.9 * s, 21.2 * s, 17.8 * s, 20.0 * s, 17.8 * s)
    ..lineTo(4.2 * s, 17.8 * s)
    ..cubicTo(3.2 * s, 17.8 * s, 2.7 * s, 17.1 * s, 2.7 * s, 16.2 * s)
    ..close();
  canvas.drawPath(path, paint);

  // laces across the instep
  final lace = Paint()
    ..color = const Color(0xFF0B1120).withValues(alpha: 0.42)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 0.85 * s
    ..strokeCap = StrokeCap.round;
  for (final line in const [(9.4, 8.6, 11.5, 9.6), (10.2, 7.2, 12.3, 8.2), (11.1, 6.1, 13.1, 7.1)]) {
    canvas.drawLine(Offset(line.$1 * s, line.$2 * s), Offset(line.$3 * s, line.$4 * s), lace);
  }

  // sweeping side panel
  final sweep = Paint()
    ..color = const Color(0xFF0B1120).withValues(alpha: 0.24)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 1.1 * s
    ..strokeCap = StrokeCap.round;
  final panel = Path()
    ..moveTo(5.4 * s, 15.4 * s)
    ..cubicTo(8.2 * s, 14.3 * s, 11.5 * s, 13.8 * s, 15.2 * s, 14.2 * s)
    ..cubicTo(17.4 * s, 14.4 * s, 19.5 * s, 14.9 * s, 21.6 * s, 15.7 * s);
  canvas.drawPath(panel, sweep);

  // studs
  for (final x in const [5.3, 8.7, 12.1, 15.6, 19.2]) {
    final rrect = RRect.fromRectAndRadius(
      Rect.fromLTWH((x - 0.675) * s, 17.6 * s, 1.35 * s, 2.3 * s),
      Radius.circular(0.6 * s),
    );
    canvas.drawRRect(rrect, paint);
  }
  canvas.restore();
}

class ShoeIcon extends StatelessWidget {
  const ShoeIcon({super.key, this.size = 18, this.color = const Color(0xFFEEF2F8)});
  final double size;
  final Color color;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: CustomPaint(size: Size.square(size), painter: _ShoePainter(color)));
}

class _ShoePainter extends CustomPainter {
  const _ShoePainter(this.color);
  final Color color;
  @override
  void paint(Canvas canvas, Size size) => drawShoe(canvas, size.center(Offset.zero), size.shortestSide, color: color);
  @override
  bool shouldRepaint(_ShoePainter old) => old.color != color;
}
