import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/api_client.dart';
import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/cut_out.dart';
import '../../shared/halftone.dart';
import '../../shared/money_ruler.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/widgets.dart';

/// He leaves: who plays like him, for the money you have? The list follows the thumb.
class MissionPage extends StatelessWidget {
  const MissionPage({super.key, required this.id});

  final int id;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Loader<Player>(
      load: () async => Player.fromJson(await Services.of(context).api.kept<Json>('/players/$id')),
      builder: (context, player, _) => Mission(player: player),
    ),
  );
}

class Mission extends StatefulWidget {
  const Mission({super.key, required this.player});

  final Player player;

  @override
  State<Mission> createState() => _MissionState();
}

class _MissionState extends State<Mission> {
  static const _ages = [21, 23, 25, 28, 40];

  late int _budget = Price.fromRuler(Price.toRuler((widget.player.marketValue ?? 40000000) / 2));
  int _age = 28;
  List<Twin>? _found;
  String? _error;
  Timer? _soon;
  int _asked = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_asked == 0) _search();
  }

  @override
  void dispose() {
    _soon?.cancel();
    super.dispose();
  }

  Future<void> _search() async {
    final turn = ++_asked;
    try {
      final answer = await Services.of(context).api.get<Json>(
        '/twins/players/${widget.player.id}',
        query: {'maxValue': _budget, 'maxAge': _age, 'excludeOwnClub': true, 'limit': 8},
      );
      // a slower answer to an older question is dropped
      if (!mounted || turn != _asked) return;
      setState(() {
        _found = [for (final t in answer['twins'] as List) Twin.fromJson(t as Json)];
        _error = null;
      });
    } on ApiError catch (e) {
      if (mounted && turn == _asked) setState(() => _error = e.message);
    }
  }

  void _later() {
    _soon?.cancel();
    _soon = Timer(const Duration(milliseconds: 220), _search);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.player, found = _found;
    return ListView(
      padding: EdgeInsets.fromLTRB(18, MediaQuery.paddingOf(context).top + 4, 18, 30 + MediaQuery.paddingOf(context).bottom),
      children: [
        Align(
          alignment: Alignment.centerLeft,
          child: IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs/${p.id}'), icon: const Icon(Icons.arrow_back_rounded)),
        ),
        Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  StretchTitle('${p.name.split(' ').last} s’en va.', size: 36),
                  const SizedBox(height: 8),
                  Text('Qui joue comme lui, dans un autre club, avec votre budget ?', style: type(15.5, color: Night.muted, height: 1.4)),
                ],
              ),
            ),
            CutOut(face: (id: p.id, name: p.name), size: 104),
          ],
        ),
        const SizedBox(height: 18),
        Panel(
          padding: const EdgeInsets.fromLTRB(6, 14, 6, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.baseline,
                  textBaseline: TextBaseline.alphabetic,
                  children: [
                    Expanded(child: Text(f.money(_budget), style: display(40, width: 100, color: Night.accent))),
                    Text('au maximum', style: type(14, color: Night.muted)),
                  ],
                ),
              ),
              MoneyRuler(
                label: 'Budget',
                value: _budget,
                pin: p.marketValue,
                onChanged: (v) {
                  setState(() => _budget = v);
                  _later();
                },
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Wrap(
                  spacing: 8,
                  children: [
                    for (final age in _ages)
                      PickChip(
                        label: age == 40 ? 'Tous les âges' : '$age ans ou moins',
                        selected: age == _age,
                        onTap: () {
                          HapticFeedback.selectionClick();
                          setState(() => _age = age);
                          _search();
                        },
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        SectionTitle(found == null || found.isEmpty ? 'Remplaçants' : f.plural(found.length, 'remplaçant'), note: p.marketValue == null ? null : 'En bleu sur la règle, son prix à lui : ${f.money(p.marketValue)}.'),
        if (_error != null)
          Text(_error!, style: type(15, color: Night.muted, height: 1.45))
        else if (found == null)
          const Padding(padding: EdgeInsets.all(28), child: Center(child: CircularProgressIndicator()))
        else if (found.isEmpty)
          Text('Personne à ce prix et à cet âge. Montez le budget, ou acceptez un joueur plus âgé.', style: type(15.5, color: Night.muted, height: 1.45))
        else
          for (final (i, twin) in found.indexed) Rise(key: ValueKey(twin.player.id), order: i, child: _row(context, twin)),
      ],
    );
  }

  Widget _row(BuildContext context, Twin twin) {
    final p = twin.player;
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Panel(
        padding: const EdgeInsets.fromLTRB(14, 12, 6, 12),
        onTap: () => context.push('/joueurs/${p.id}'),
        child: Row(
          children: [
            Avatar(face: (id: p.id, name: p.name), size: 54),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(p.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: type(17, weight: 780)),
                  const SizedBox(height: 2),
                  Text([?p.club, if (p.age != null) '${p.age} ans'].join(', '), maxLines: 1, overflow: TextOverflow.ellipsis, style: type(13.5, color: Night.muted)),
                  Text(f.money(p.marketValue), style: type(14.5, weight: 720)),
                ],
              ),
            ),
            Text('${f.decimal(twin.score, 0)} %', style: display(24, color: Night.accent, width: 90)),
            IconButton(tooltip: 'Les mettre face à face', onPressed: () => context.push('/joueurs/${widget.player.id}/duel?contre=${p.id}'), icon: const Icon(Icons.compare_arrows_rounded)),
          ],
        ),
      ),
    );
  }
}
