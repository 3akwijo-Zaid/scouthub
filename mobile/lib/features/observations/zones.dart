import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../shared/theme.dart';
import '../../shared/tilt.dart';

typedef Zone = ({int x, int y});

/// A pitch to touch where the player shows up; he attacks to the right. Without [onChanged] it only shows the zones.
class ZonePitch extends StatefulWidget {
  const ZonePitch({super.key, required this.zones, this.onChanged});

  final List<Zone> zones;
  final ValueChanged<List<Zone>>? onChanged;

  /// What the server accepts ("100,100;" is at most eight characters, 600 in all).
  static const limit = 60;

  @override
  State<ZonePitch> createState() => _ZonePitchState();
}

class _ZonePitchState extends State<ZonePitch> with SingleTickerProviderStateMixin {
  late final _wave = AnimationController(vsync: this, duration: const Duration(milliseconds: 620));

  @override
  void dispose() {
    _wave.dispose();
    super.dispose();
  }

  void _add(Offset p, Size size, {bool dragging = false}) {
    if (widget.zones.length >= ZonePitch.limit || !(Offset.zero & size).contains(p)) return;
    final zone = (x: (p.dx / size.width * 100).round(), y: (p.dy / size.height * 100).round());
    final last = widget.zones.lastOrNull;
    if (dragging && last != null && (last.x - zone.x).abs() + (last.y - zone.y).abs() < 9) return;
    HapticFeedback.selectionClick();
    if (!calm(context)) _wave.forward(from: 0);
    widget.onChanged!([...widget.zones, zone]);
  }

  @override
  Widget build(BuildContext context) => Semantics(
    label: widget.onChanged == null
        ? 'Terrain, ${widget.zones.length} zones où il a été vu'
        : 'Terrain. Touchez les endroits où il intervient, il attaque vers la droite. ${widget.zones.length} zones notées.',
    child: AspectRatio(
      aspectRatio: 1.54,
      child: LayoutBuilder(
        builder: (context, box) {
          final picture = CustomPaint(size: box.biggest, painter: _ZonePainter(widget.zones, _wave));
          return ClipRRect(
            borderRadius: BorderRadius.circular(18),
            child: widget.onChanged == null
                ? picture
                : GestureDetector(
                    onTapDown: (e) => _add(e.localPosition, box.biggest),
                    onHorizontalDragUpdate: (e) => _add(e.localPosition, box.biggest, dragging: true),
                    onVerticalDragUpdate: (e) => _add(e.localPosition, box.biggest, dragging: true),
                    child: picture,
                  ),
          );
        },
      ),
    ),
  );
}

class _ZonePainter extends CustomPainter {
  _ZonePainter(this.zones, this.wave) : super(repaint: wave);

  final List<Zone> zones;
  final Animation<double> wave;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = Night.pitch);
    final stripe = Paint()..color = Colors.white.withValues(alpha: 0.045);
    for (var i = 0; i < 12; i += 2) {
      canvas.drawRect(Rect.fromLTWH(size.width * i / 12, 0, size.width / 12, size.height), stripe);
    }
    final line = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1.4
      ..color = Colors.white.withValues(alpha: 0.42);
    final w = size.width, h = size.height, m = w * 0.03;
    canvas
      ..drawRect(Rect.fromLTRB(m, m, w - m, h - m), line)
      ..drawLine(Offset(w / 2, m), Offset(w / 2, h - m), line)
      ..drawCircle(Offset(w / 2, h / 2), h * 0.135, line)
      ..drawRect(Rect.fromLTRB(m, h * 0.22, m + w * 0.15, h * 0.78), line)
      ..drawRect(Rect.fromLTRB(w - m - w * 0.15, h * 0.22, w - m, h * 0.78), line)
      ..drawRect(Rect.fromLTRB(m, h * 0.36, m + w * 0.055, h * 0.64), line)
      ..drawRect(Rect.fromLTRB(w - m - w * 0.055, h * 0.36, w - m, h * 0.64), line);
    for (var i = 0; i < zones.length; i++) {
      final at = Offset(zones[i].x / 100 * w, zones[i].y / 100 * h), last = i == zones.length - 1 && wave.isAnimating;
      final r = w * 0.1 * (last ? Curves.easeOutBack.transform(wave.value) : 1);
      canvas.drawCircle(at, r, Paint()..shader = RadialGradient(colors: [Night.accent.withValues(alpha: 0.7), Night.accent.withValues(alpha: 0)]).createShader(Rect.fromCircle(center: at, radius: r + 0.1)));
      if (last) {
        canvas.drawCircle(at, w * 0.2 * wave.value, Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 2.5
          ..color = Night.accent.withValues(alpha: 1 - wave.value));
      }
    }
  }

  @override
  bool shouldRepaint(_ZonePainter old) => old.zones != zones;
}
