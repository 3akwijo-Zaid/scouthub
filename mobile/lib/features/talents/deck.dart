import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../shared/theme.dart';
import '../../shared/tilt.dart';

/// A pile of cards thrown with the thumb: right to keep, left to pass.
class Deck extends StatefulWidget {
  const Deck({super.key, required this.length, required this.builder, required this.onThrow, this.controller});

  final int length;

  /// [front] is false for the card that waits underneath.
  final Widget Function(BuildContext context, int index, bool front) builder;
  final void Function(int index, bool kept) onThrow;
  final DeckController? controller;

  @override
  State<Deck> createState() => _DeckState();
}

/// Throws the front card from a button: nobody is obliged to swipe.
class DeckController {
  _DeckState? _deck;

  void fling({required bool keep}) => _deck?._fling(keep ? 1 : -1);
}

class _DeckState extends State<Deck> with SingleTickerProviderStateMixin {
  late final _motion = AnimationController(vsync: this, duration: const Duration(milliseconds: 300));
  Offset _at = Offset.zero, _from = Offset.zero, _to = Offset.zero;
  double _width = 1;
  bool _leaving = false, _ready = false;

  @override
  void initState() {
    super.initState();
    widget.controller?._deck = this;
    _motion.addListener(() => setState(() => _at = Offset.lerp(_from, _to, (_leaving ? Curves.easeIn : Curves.easeOutBack).transform(_motion.value))!));
  }

  @override
  void dispose() {
    widget.controller?._deck = null;
    _motion.dispose();
    super.dispose();
  }

  void _drag(DragUpdateDetails e) {
    if (_leaving) return;
    setState(() => _at += e.delta);
    // a click in the hand at the moment letting go would throw the card
    final ready = _at.dx.abs() > _width * 0.27;
    if (ready != _ready) {
      _ready = ready;
      HapticFeedback.selectionClick();
    }
  }

  void _release(DragEndDetails e) {
    if (_leaving) return;
    final speed = e.velocity.pixelsPerSecond.dx;
    if (_ready || (speed.abs() > 900 && speed.sign == _at.dx.sign)) {
      _fling(_at.dx.sign);
    } else {
      _go(Offset.zero);
    }
  }

  Future<void> _go(Offset target) {
    _from = _at;
    _to = target;
    return _motion.forward(from: 0).orCancel.catchError((Object _) {});
  }

  Future<void> _fling(double side) async {
    if (_leaving || widget.length == 0) return;
    _leaving = true;
    HapticFeedback.mediumImpact();
    if (!calm(context)) await _go(Offset(side * _width * 1.5, _at.dy + 60));
    if (!mounted) return;
    setState(() {
      _at = Offset.zero;
      _leaving = _ready = false;
    });
    widget.onThrow(0, side > 0);
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      _width = box.maxWidth;
      final pull = (_at.dx / _width).clamp(-1.0, 1.0), rise = min(1.0, _at.distance / (_width * 0.4));
      return Stack(
        fit: StackFit.expand,
        children: [
          if (widget.length > 1)
            // hidden from screen readers: the buttons act on the front card
            ExcludeSemantics(
              child: IgnorePointer(
                child: Transform.scale(scale: 0.93 + 0.07 * rise, child: Opacity(opacity: 0.55 + 0.45 * rise, child: widget.builder(context, 1, false))),
              ),
            ),
          GestureDetector(
            onPanUpdate: _drag,
            onPanEnd: _release,
            child: Transform.translate(
              offset: _at,
              child: Transform.rotate(
                angle: pull * 0.24,
                alignment: Alignment.bottomCenter,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    widget.builder(context, 0, true),
                    _stamp('Suivi', pull, Night.accent, Alignment.topLeft, -0.2),
                    _stamp('Passé', -pull, Night.down, Alignment.topRight, 0.2),
                  ],
                ),
              ),
            ),
          ),
        ],
      );
    },
  );

  Widget _stamp(String text, double pull, Color color, Alignment corner, double turn) => IgnorePointer(
    child: Opacity(
      opacity: (pull * 4).clamp(0, 1),
      child: Align(
        alignment: corner,
        child: Padding(
          padding: const EdgeInsets.all(28),
          child: Transform.rotate(
            angle: turn,
            child: DecoratedBox(
              decoration: BoxDecoration(color: Night.bg, borderRadius: BorderRadius.circular(14), border: Border.all(color: color, width: 5)),
              child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9), child: Text(text, style: display(34, color: color))),
            ),
          ),
        ),
      ),
    ),
  );
}
