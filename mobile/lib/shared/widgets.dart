import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/api_client.dart';
import '../core/format.dart';
import 'services.dart';
import 'theme.dart';
import 'tilt.dart';

/// A headline that opens from condensed to wide when it appears, like a shirt pulled on.
class StretchTitle extends StatelessWidget {
  const StretchTitle(this.text, {super.key, this.size = 40, this.color = Night.fg, this.maxLines, this.width = 112});

  final String text;
  final double size, width;
  final Color color;
  final int? maxLines;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder<double>(
    key: ValueKey(text),
    tween: Tween(begin: calm(context) ? 1 : 0, end: 1),
    duration: const Duration(milliseconds: 620),
    curve: Curves.easeOutBack,
    builder: (context, t, _) => Text(
      text,
      maxLines: maxLines,
      overflow: maxLines == null ? null : TextOverflow.ellipsis,
      style: display(size, width: (62 + (width - 62) * t).clamp(62, 125), color: color),
    ),
  );
}

/// Content that rises into place, one block after the other.
class Rise extends StatelessWidget {
  const Rise({super.key, required this.child, this.order = 0});

  final Widget child;
  final int order;

  @override
  Widget build(BuildContext context) {
    final length = 380 + order * 70;
    return TweenAnimationBuilder<double>(
      tween: Tween(begin: calm(context) ? 1 : 0, end: 1),
      duration: Duration(milliseconds: length),
      curve: Interval(order * 70 / length, 1, curve: Curves.easeOutCubic),
      builder: (context, t, child) => Opacity(opacity: t, child: Transform.translate(offset: Offset(0, 22 * (1 - t)), child: child)),
      child: child,
    );
  }
}

/// A bar that fills when it appears. [value] from 0 to 100.
class Bar extends StatelessWidget {
  const Bar({super.key, required this.label, required this.value, this.trailing, this.strong = false});

  final String label;
  final double value;
  final String? trailing;
  final bool strong;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$label : ${trailing ?? value.round()}',
    excludeSemantics: true,
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(child: Text(label, style: type(14, color: strong ? Night.fg : Night.muted, weight: strong ? 700 : 500))),
              Text(trailing ?? '${value.round()}', style: type(14, weight: 760)),
            ],
          ),
          const SizedBox(height: 5),
          ClipRRect(
            borderRadius: BorderRadius.circular(4),
            child: TweenAnimationBuilder<double>(
              tween: Tween(begin: 0, end: (value / 100).clamp(0, 1)),
              duration: calm(context) ? Duration.zero : const Duration(milliseconds: 900),
              curve: Curves.easeOutCubic,
              builder: (context, t, _) => LinearProgressIndicator(value: t, minHeight: 7, color: strong ? Night.accent : const Color(0xFF5583E6), backgroundColor: Night.raised),
            ),
          ),
        ],
      ),
    ),
  );
}

/// An opaque block, so that the lines of the pitch never cross a text.
class Panel extends StatelessWidget {
  const Panel({super.key, required this.child, this.onTap, this.padding = const EdgeInsets.all(18), this.color = Night.mist});

  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  final Color color;

  @override
  Widget build(BuildContext context) => Material(
    color: color,
    borderRadius: BorderRadius.circular(22),
    clipBehavior: Clip.antiAlias,
    child: InkWell(onTap: onTap, child: Padding(padding: padding, child: child)),
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.text, {super.key, this.note});

  final String text;
  final String? note;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 30, bottom: 12),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(header: true, child: Text(text, style: display(22))),
        if (note != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(note!, style: type(13, color: Night.muted, height: 1.4))),
      ],
    ),
  );
}

/// Loads something, then shows it. Errors say what happened and offer to try again.
class Loader<T> extends StatefulWidget {
  const Loader({super.key, required this.load, required this.builder, this.refresh, this.waiting});

  final Future<T> Function() load;
  final Widget Function(BuildContext context, T data, Future<void> Function() reload) builder;

  /// Loads again each time it notifies.
  final Listenable? refresh;

  /// Shown before the first answer, instead of a spinner.
  final Widget? waiting;

  @override
  State<Loader<T>> createState() => _LoaderState<T>();
}

class _LoaderState<T> extends State<Loader<T>> {
  T? _data;
  Object? _error;
  int _run = 0;

  @override
  void initState() {
    super.initState();
    widget.refresh?.addListener(_reload);
    WidgetsBinding.instance.addPostFrameCallback((_) => _reload());
  }

  @override
  void dispose() {
    widget.refresh?.removeListener(_reload);
    super.dispose();
  }

  Future<void> _reload() async {
    if (!mounted) return;
    final run = ++_run;
    if (_error != null) setState(() => _error = null);
    try {
      final data = await widget.load();
      if (mounted && run == _run) setState(() => _data = data);
    } on ApiError catch (e) {
      if (!mounted || run != _run) return;
      if (_data == null) {
        setState(() => _error = e);
      } else {
        toast(context, e.message); // keep what is on screen
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    if (data != null) return widget.builder(context, data, _reload);
    if (_error != null) {
      return Empty(title: 'Rien n’est arrivé', text: '$_error', action: OutlinedButton(onPressed: _reload, child: const Text('Réessayer')));
    }
    if (widget.waiting != null) return widget.waiting!;
    return const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator(color: Night.accent, semanticsLabel: 'Chargement')));
  }
}

class Empty extends StatelessWidget {
  const Empty({super.key, required this.title, required this.text, this.action});

  final String title, text;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Panel(
        padding: const EdgeInsets.all(26),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: display(26)),
            const SizedBox(height: 10),
            Text(text, style: type(16, color: Night.muted, height: 1.45)),
            if (action != null) Padding(padding: const EdgeInsets.only(top: 20), child: action),
          ],
        ),
      ),
    ),
  );
}

void toast(BuildContext context, String text, {Duration duration = const Duration(seconds: 4)}) {
  ScaffoldMessenger.maybeOf(context)
    ?..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(text), duration: duration));
}

/// Runs something that talks to the server; a refusal becomes a message on screen. True when it went through.
Future<bool> attempt(BuildContext context, Future<void> Function() action) async {
  try {
    await action();
    return true;
  } on ApiError catch (e) {
    if (context.mounted) toast(context, e.message);
    return false;
  }
}

/// The shirt of the brand: dashed outline for "not followed", green for "followed".
class ShirtIcon extends StatelessWidget {
  const ShirtIcon({super.key, this.on = false, this.size = 28, this.color = Night.fg});

  final bool on;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => CustomPaint(size: Size(size, size * 46 / 48), painter: _ShirtIconPainter(on, color));
}

class _ShirtIconPainter extends CustomPainter {
  const _ShirtIconPainter(this.on, this.color);

  final bool on;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 48);
    final body = Path()..moveTo(16, 4)..quadraticBezierTo(24, 14, 32, 4)..lineTo(35, 5.3)..lineTo(35, 43)..lineTo(13, 43)..lineTo(13, 5.3)..close();
    final left = Path()..moveTo(13, 5.3)..lineTo(2.6, 10.6)..lineTo(6.9, 21.6)..lineTo(13, 19.2)..close();
    final right = Path()..moveTo(35, 5.3)..lineTo(45.4, 10.6)..lineTo(41.1, 21.6)..lineTo(35, 19.2)..close();
    if (on) {
      canvas
        ..drawPath(left, Paint()..color = color)
        ..drawPath(right, Paint()..color = color)
        ..drawPath(body, Paint()..color = Night.accent);
      return;
    }
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 2.4
      ..strokeJoin = StrokeJoin.round
      ..color = color;
    canvas
      ..drawPath(left, stroke)
      ..drawPath(right, stroke)
      ..drawPath(body, stroke);
  }

  @override
  bool shouldRepaint(_ShirtIconPainter old) => old.on != on || old.color != color;
}

/// Follow or stop following a player.
class FollowButton extends StatelessWidget {
  const FollowButton({super.key, required this.playerId, required this.name});

  final int playerId;
  final String name;

  @override
  Widget build(BuildContext context) {
    final list = Services.of(context).watchlist;
    return ListenableBuilder(
      listenable: list,
      builder: (context, _) {
        final on = list.follows(playerId);
        return IconButton(
          onPressed: list.busy(playerId)
              ? null
              : () async {
                  HapticFeedback.lightImpact();
                  if (await attempt(context, () => list.toggle(playerId)) && context.mounted) toast(context, on ? '$name n’est plus suivi.' : '$name est suivi. Vous serez alerté s’il change de valeur ou de forme.');
                },
          tooltip: on ? 'Ne plus suivre $name' : 'Suivre $name',
          style: IconButton.styleFrom(backgroundColor: Night.raised, fixedSize: const Size(52, 52)),
          icon: AnimatedScale(scale: on ? 1.12 : 1, duration: const Duration(milliseconds: 260), curve: Curves.easeOutBack, child: ShirtIcon(on: on)),
        );
      },
    );
  }
}

/// One choice among a few.
class PickChip extends StatelessWidget {
  const PickChip({super.key, required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => ChoiceChip(
    label: Text(label),
    selected: selected,
    showCheckmark: false,
    labelStyle: type(14, weight: 700, color: selected ? Night.bg : Night.fg),
    selectedColor: Night.accent,
    backgroundColor: Night.raised,
    side: BorderSide.none,
    shape: const StadiumBorder(),
    onSelected: (_) => onTap(),
  );
}

/// Says that the page comes from the phone, as long as the server does not answer.
class OfflineNote extends StatelessWidget {
  const OfflineNote({super.key});

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: Services.of(context).api.offline,
    builder: (context, offline, _) => AnimatedSize(
      duration: calm(context) ? Duration.zero : const Duration(milliseconds: 260),
      child: !offline
          ? const SizedBox(width: double.infinity)
          : Container(
              width: double.infinity,
              color: Night.raised,
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Row(
                children: [
                  const Icon(Icons.cloud_off_rounded, size: 18, color: Night.warn),
                  const SizedBox(width: 10),
                  Expanded(child: Text('Hors ligne : vous voyez ce que le téléphone a gardé.', style: type(13, height: 1.3))),
                ],
              ),
            ),
    ),
  );
}

/// Coloured label of a scout's opinion or of a change.
class Label extends StatelessWidget {
  const Label(this.text, {super.key, this.color = Night.accent});

  final String text;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(8)),
    child: Text(text, style: type(13, weight: 700, color: color)),
  );
}

/// Change of value since the player is followed.
class Delta extends StatelessWidget {
  const Delta(this.pct, {super.key});

  final double? pct;

  @override
  Widget build(BuildContext context) => pct == null
      ? const SizedBox.shrink()
      : Text(signed(pct!), style: type(16, weight: 800, color: pct!.round() == 0 ? Night.muted : pct! > 0 ? Night.accent : Night.down));
}
