import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../../core/format.dart' as f;
import '../../core/models.dart';
import '../../shared/services.dart';
import '../../shared/theme.dart';
import '../../shared/halftone.dart';
import '../../shared/widgets.dart';

const leagues = ['GB1', 'ES1', 'IT1', 'L1', 'FR1'];

typedef _Club = ({int id, String name, double value, double young, double ending});

/// What the size of a name stands for.
enum _Lens {
  value('Les plus chers', 'valeur connue de l’effectif'),
  young('Les plus jeunes', 'joueurs de moins de 23 ans'),
  ending('Fins de contrat', 'contrats bientôt finis');

  const _Lens(this.label, this.unit);

  final String label, unit;

  double of(_Club c) => switch (this) { value => c.value, young => c.young, ending => c.ending };

  String write(_Club c) => switch (this) { value => f.money(c.value.round()), _ => '${of(c).round()}' };
}

/// The five leagues, one after the other under the thumb. The bigger the name, the bigger the figure.
class ClubsPage extends StatefulWidget {
  const ClubsPage({super.key});

  @override
  State<ClubsPage> createState() => _ClubsPageState();
}

class _ClubsPageState extends State<ClubsPage> {
  String _league = leagues.first;
  _Lens _lens = _Lens.value;

  void _pick(VoidCallback change) {
    HapticFeedback.selectionClick();
    setState(change);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      bottom: false,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 4, 18, 6),
            child: Row(
              children: [
                IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/joueurs'), icon: const Icon(Icons.arrow_back_rounded)),
                const Expanded(child: StretchTitle('Clubs', size: 30)),
              ],
            ),
          ),
          _strip([for (final code in leagues) PickChip(label: f.league(code), selected: code == _league, onTap: () => _pick(() => _league = code))]),
          Expanded(
            child: Loader<Json>(
              key: ValueKey(_league),
              load: () => Services.of(context).api.kept<Json>('/dashboards/leagues/$_league'),
              builder: (context, data, _) => _names(data),
            ),
          ),
        ],
      ),
    ),
  );

  Widget _strip(List<Widget> chips) => SizedBox(
    height: 60,
    child: ListView(
      scrollDirection: Axis.horizontal,
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
      children: [for (final chip in chips) Padding(padding: const EdgeInsets.only(right: 8), child: chip)],
    ),
  );

  Widget _names(Json data) {
    double n(Object? v) => (v as num?)?.toDouble() ?? 0;
    final clubs = [
      for (final c in data['clubs'] as List)
        if ((c as Json)['id'] != null && c['name'] != null)
          (id: (c['id'] as num).toInt(), name: c['name'] as String, value: n(c['squadValue']), young: n(c['under23']), ending: n(c['expiringContracts'])),
    ]..sort((a, b) => _lens.of(b) != _lens.of(a) ? _lens.of(b).compareTo(_lens.of(a)) : a.name.compareTo(b.name));
    final most = clubs.map(_lens.of).fold(0.0, max), total = clubs.map((c) => c.value).fold(0.0, (a, b) => a + b);
    final league = data['league'] as Json? ?? const {}, age = league['averageAge'] as num?;
    return ListView(
      padding: EdgeInsets.fromLTRB(18, 4, 18, 30 + MediaQuery.paddingOf(context).bottom),
      children: [
        Text(
          [f.plural(clubs.length, 'club'), if (total > 0) '${f.decimal(total / 1e9)} milliards d’euros', if (age != null) '${f.decimal(age.toDouble())} ans en moyenne'].join(', '),
          style: type(15, color: Night.muted, height: 1.4),
        ),
        const SizedBox(height: 12),
        Wrap(spacing: 8, children: [for (final l in _Lens.values) PickChip(label: l.label, selected: l == _lens, onTap: () => _pick(() => _lens = l))]),
        const SizedBox(height: 14),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: clubs.length,
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(crossAxisCount: 4, mainAxisSpacing: 10, crossAxisSpacing: 10, childAspectRatio: 0.88),
          itemBuilder: (context, i) => _name(clubs[i], most <= 0 ? 0 : sqrt(_lens.of(clubs[i]) / most)),
        ),
        const SizedBox(height: 14),
        Text('Le chiffre sous le logo : ${_lens.unit}.', style: type(13, color: Night.muted)),
      ],
    );
  }

  Widget _name(_Club club, double share) => Semantics(
    key: ValueKey(club.id),
    button: true,
    label: '${club.name}, ${_lens.write(club)} ${_lens == _Lens.value ? '' : _lens.unit}',
    excludeSemantics: true,
    child: InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: () => context.push('/clubs/${club.id}?nom=${Uri.encodeQueryComponent(club.name)}'),
      child: Container(
        padding: const EdgeInsets.all(10),
        decoration: BoxDecoration(color: Night.raised.withValues(alpha: 0.55), borderRadius: BorderRadius.circular(18), border: Border.all(color: share > 0.99 ? Night.accent.withValues(alpha: 0.35) : Night.line.withValues(alpha: 0.12))),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Flexible(child: FittedBox(fit: BoxFit.scaleDown, child: Crest(clubId: club.id, name: club.name, size: 48))),
          const SizedBox(height: 6),
          Text(_lens.write(club), maxLines: 1, style: type(12, weight: 800, color: share > 0.99 ? Night.accent : Night.muted)),
        ]),
      ),
    ),
  );
}
