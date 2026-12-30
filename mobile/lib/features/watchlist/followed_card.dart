import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/flight.dart';
import '../../shared/halftone.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/tilt.dart';
import '../../shared/widgets.dart';

/// Colour of each step, the same on the card and behind it.
Color stageColor(Stage stage) => switch (stage) {
  Stage.watch => Night.muted,
  Stage.contacted => const Color(0xFF8FB0FF),
  Stage.talks => Night.warn,
  Stage.signed => Night.accent,
  Stage.dropped => Night.down,
};

/// A followed player. Pulled to the right he moves one step forward, to the left he is set aside; the colour of the
/// step fills in behind him. The button on the card does the same, for whoever does not swipe.
class FollowedCard extends StatefulWidget {
  const FollowedCard({super.key, required this.item});

  final WatchItem item;

  @override
  State<FollowedCard> createState() => _FollowedCardState();
}

class _FollowedCardState extends State<FollowedCard> with SingleTickerProviderStateMixin {
  static const _enough = 0.28;

  late final _back = AnimationController(vsync: this, duration: const Duration(milliseconds: 320));
  double _at = 0, _from = 0, _width = 1;
  bool _ready = false;

  /// The step behind the card. Kept while it springs back, so that the colour does not change on the way.
  Stage? _behind;

  @override
  void initState() {
    super.initState();
    _back.addListener(() => setState(() => _at = _from * (1 - Curves.easeOutCubic.transform(_back.value))));
  }

  @override
  void dispose() {
    _back.dispose();
    super.dispose();
  }

  Stage? _toward(double at) => at > 0 ? widget.item.status.next : (widget.item.status == Stage.dropped ? null : Stage.dropped);

  void _drag(DragUpdateDetails e) {
    _back.stop();
    final next = _at + e.delta.dx, stage = _toward(next);
    setState(() {
      // nowhere to go on this side: the card resists
      _at = stage == null ? (_at + e.delta.dx * 0.25).clamp(-36, 36) : next.clamp(-_width * 0.62, _width * 0.62);
      _behind = stage;
    });
    final ready = stage != null && _at.abs() > _width * _enough;
    if (ready != _ready) {
      _ready = ready;
      HapticFeedback.selectionClick();
    }
  }

  void _release([DragEndDetails? _]) {
    final stage = _ready ? _toward(_at) : null;
    _ready = false;
    _from = _at;
    if (calm(context)) {
      setState(() => _at = 0);
    } else {
      _back.forward(from: 0);
    }
    if (stage == null) return;
    HapticFeedback.mediumImpact();
    final list = Services.of(context).watchlist, item = widget.item;
    attempt(context, () => list.update(item, status: stage));
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      _width = box.maxWidth;
      final stage = _behind, right = _at > 0;
      return ClipRRect(
        borderRadius: BorderRadius.circular(22),
        child: Stack(
          children: [
            if (_at != 0 && stage != null)
              Positioned.fill(
                child: ColoredBox(
                  color: Color.lerp(Night.raised, stageColor(stage), (_at.abs() / (_width * _enough)).clamp(0, 1))!,
                  child: Align(
                    alignment: right ? Alignment.centerLeft : Alignment.centerRight,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 4),
                      // as wide as the card opens when the step is taken: the word is read whole
                      child: SizedBox(
                        width: _width * _enough,
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(right ? Icons.arrow_forward_rounded : Icons.close_rounded, color: Night.bg, size: 24),
                            const SizedBox(height: 4),
                            Text(stage.label, textAlign: TextAlign.center, style: type(14, weight: 800, width: 84, color: Night.bg, height: 1.1)),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            GestureDetector(
              onHorizontalDragUpdate: _drag,
              onHorizontalDragEnd: _release,
              onHorizontalDragCancel: _release,
              child: Transform.translate(offset: Offset(_at, 0), child: _card(context, widget.item)),
            ),
          ],
        ),
      );
    },
  );

  Widget _card(BuildContext context, WatchItem p) {
    final face = (id: p.playerId, name: p.name);
    return Panel(
      padding: const EdgeInsets.fromLTRB(11, 11, 4, 11),
      onTap: () => openPlayer(context, face, from: 'suivis'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              FlyingFace(from: 'suivis', face: face, child: Avatar(face: face, size: 54)),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(p.name, style: type(17, weight: 760)),
                    Text(
                      [f.role(p.position), ?p.club, if (p.age != null) '${p.age} ans'].where((s) => s.isNotEmpty).join(', '),
                      style: type(13.5, color: Night.muted, height: 1.35),
                    ),
                    const SizedBox(height: 7),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        Label(p.status.label, color: stageColor(p.status)),
                        if (p.priority == Priority.high) const Label('Priorité haute', color: Night.warn),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [if (p.marketValue != null) Text(f.money(p.marketValue), style: type(14.5, weight: 760)), Delta(p.valueChangePct)],
              ),
              IconButton(
                tooltip: 'Modifier le suivi de ${p.name}',
                onPressed: () => showFollowSheet(context, p),
                icon: const Icon(Icons.more_vert_rounded, color: Night.muted),
              ),
            ],
          ),
          if (p.note != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(4, 10, 12, 0),
              child: Text(p.note!, maxLines: 2, overflow: TextOverflow.ellipsis, style: type(14, height: 1.4)),
            ),
        ],
      ),
    );
  }
}

/// Step, priority and note of a followed player.
Future<void> showFollowSheet(BuildContext context, WatchItem item) => showModalBottomSheet<void>(
  context: context,
  isScrollControlled: true,
  useSafeArea: true,
  backgroundColor: Night.surface,
  builder: (_) => _FollowSheet(item: item),
);

class _FollowSheet extends StatefulWidget {
  const _FollowSheet({required this.item});

  final WatchItem item;

  @override
  State<_FollowSheet> createState() => _FollowSheetState();
}

class _FollowSheetState extends State<_FollowSheet> {
  late var _status = widget.item.status;
  late var _priority = widget.item.priority;
  late final _note = TextEditingController(text: widget.item.note);
  bool _busy = false;

  /// Said inside the sheet: a message at the bottom of the page would be hidden behind it.
  String? _error;

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  Future<void> _do(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      if (mounted) Navigator.pop(context);
    } on ApiError catch (e) {
      if (!mounted) return;
      setState(() {
        _busy = false;
        _error = e.message;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final list = Services.of(context).watchlist, item = widget.item;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(18, 22, 18, 18 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(item.name, style: display(26)),
          const SectionTitle('Où en êtes-vous ?'),
          Wrap(
            spacing: 8,
            children: [for (final s in Stage.values) PickChip(label: s.label, selected: s == _status, onTap: () => setState(() => _status = s))],
          ),
          const SectionTitle('Priorité'),
          Wrap(
            spacing: 8,
            children: [for (final p in Priority.values) PickChip(label: p.label, selected: p == _priority, onTap: () => setState(() => _priority = p))],
          ),
          const SizedBox(height: 22),
          TextField(
            controller: _note, minLines: 2, maxLines: 5, maxLength: 2000, textCapitalization: TextCapitalization.sentences,
            decoration: const InputDecoration(labelText: 'Note', hintText: 'Ce qu’il faut retenir'),
          ),
          if (_error != null) Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(_error!, style: type(14.5, color: Night.down, height: 1.4))),
          FilledButton(
            onPressed: _busy ? null : () => _do(() => list.update(item, status: _status, priority: _priority, note: _note.text)),
            child: const Text('Enregistrer'),
          ),
          TextButton(
            onPressed: _busy ? null : () => _do(() => list.toggle(item.playerId)),
            child: Text('Ne plus suivre', style: type(15, weight: 700, color: Night.down)),
          ),
        ],
      ),
    );
  }
}
