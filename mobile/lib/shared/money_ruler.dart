import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/format.dart' as f;
import 'theme.dart';

/// A price between 500 k€ and 200 M€, on a scale where each step costs the thumb the same way:
/// from 1 to 2 M€ is as far as from 50 to 100.
abstract final class Price {
  static const least = 500000, most = 200000000;

  static double toRuler(num value) => (log(value.clamp(least, most) / least) / log(most / least)).toDouble();

  /// Rounded as people say it: 750 k€, 3,5 M€, 45 M€.
  static int fromRuler(double at) {
    final raw = least * pow(most / least, at.clamp(0, 1));
    final step = switch (raw) { < 1000000 => 50000, < 10000000 => 500000, < 50000000 => 1000000, _ => 5000000 };
    return ((raw / step).round() * step).clamp(least, most);
  }
}

/// The ruler under the thumb. A click for each price, and marks for what is already known.
class MoneyRuler extends StatelessWidget {
  const MoneyRuler({super.key, required this.value, required this.onChanged, this.onEnd, this.band, this.pin, required this.label});

  final int value;
  final ValueChanged<int> onChanged;
  final VoidCallback? onEnd;

  /// A range drawn on the ruler.
  final (num, num)? band;

  /// A known price.
  final num? pin;
  final String label;

  void _to(double x, double width) {
    final next = Price.fromRuler((x - _Ruler.side) / (width - 2 * _Ruler.side));
    if (next == value) return;
    HapticFeedback.selectionClick();
    onChanged(next);
  }

  void _step(int way) {
    onChanged(Price.fromRuler(Price.toRuler(value) + way * 0.05));
    onEnd?.call();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) => Semantics(
      slider: true,
      label: label,
      value: f.money(value),
      increasedValue: f.money(Price.fromRuler(Price.toRuler(value) + 0.05)),
      decreasedValue: f.money(Price.fromRuler(Price.toRuler(value) - 0.05)),
      onIncrease: () => _step(1),
      onDecrease: () => _step(-1),
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapUp: (d) {
          _to(d.localPosition.dx, box.maxWidth);
          onEnd?.call();
        },
        onHorizontalDragUpdate: (d) => _to(d.localPosition.dx, box.maxWidth),
        onHorizontalDragEnd: (_) => onEnd?.call(),
        child: SizedBox(height: 76, width: double.infinity, child: CustomPaint(painter: _Ruler(Price.toRuler(value), band, pin))),
      ),
    ),
  );
}

class _Ruler extends CustomPainter {
  const _Ruler(this.at, this.band, this.pin);

  static const side = 16.0;

  final double at;
  final (num, num)? band;
  final num? pin;

  @override
  void paint(Canvas canvas, Size size) {
    double x(double v) => side + (size.width - 2 * side) * v;
    const base = 44.0;
    final range = band;
    if (range != null) {
      canvas.drawRRect(
        RRect.fromLTRBR(x(Price.toRuler(range.$1)), base - 26, x(Price.toRuler(range.$2)), base, const Radius.circular(7)),
        Paint()..color = Night.accent.withValues(alpha: 0.28),
      );
    }
    for (var i = 0; i <= 40; i++) {
      final v = i / 40, near = (1 - (v - at).abs() * 7).clamp(0.0, 1.0);
      canvas.drawLine(
        Offset(x(v), base), Offset(x(v), base - (i % 5 == 0 ? 16 : 9) - near * 10),
        Paint()
          ..color = Color.lerp(Night.line.withValues(alpha: 0.45), Night.fg, near)!
          ..strokeWidth = 1.6
          ..strokeCap = StrokeCap.round,
      );
    }
    for (final m in const [1000000, 10000000, 100000000]) {
      final text = TextPainter(text: TextSpan(text: f.money(m), style: type(12, color: Night.muted)), textDirection: TextDirection.ltr)..layout();
      text.paint(canvas, Offset(x(Price.toRuler(m)) - text.width / 2, base + 14));
    }
    if (pin != null) {
      final p = x(Price.toRuler(pin!));
      canvas.drawLine(Offset(p, base - 30), Offset(p, base + 2), Paint()..color = _known..strokeWidth = 3);
      canvas.drawCircle(Offset(p, base - 32), 5, Paint()..color = _known);
    }
    // the thumb
    canvas.drawLine(Offset(x(at), base - 34), Offset(x(at), base + 2), Paint()..color = Night.fg..strokeWidth = 3.5..strokeCap = StrokeCap.round);
    canvas.drawCircle(Offset(x(at), base + 2), 9, Paint()..color = Night.fg);
  }

  static const _known = Color(0xFF7C9BE6);

  @override
  bool shouldRepaint(_Ruler old) => old.at != at || old.band != band || old.pin != pin;
}
