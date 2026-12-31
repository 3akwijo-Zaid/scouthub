import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../shared/theme.dart';
import '../../shared/widgets.dart';
import '../galaxy/zones.dart' show plain;
import 'terms.dart';

/// Every number of the app in plain French. One touch opens a word.
class GlossaryPage extends StatefulWidget {
  const GlossaryPage({super.key});

  @override
  State<GlossaryPage> createState() => _GlossaryPageState();
}

class _GlossaryPageState extends State<GlossaryPage> {
  String _text = '';
  String? _open;

  @override
  Widget build(BuildContext context) {
    final wanted = plain(_text);
    final found = terms.where((t) => wanted.isEmpty || plain('${t.label} ${t.short}').contains(wanted)).toList();
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: ListView(
          padding: EdgeInsets.fromLTRB(18, 4, 18, 30 + MediaQuery.paddingOf(context).bottom),
          children: [
            Row(
              children: [
                IconButton(tooltip: 'Retour', onPressed: () => context.canPop() ? context.pop() : context.go('/'), icon: const Icon(Icons.arrow_back_rounded)),
                const Expanded(child: StretchTitle('Glossaire', size: 30)),
              ],
            ),
            const SizedBox(height: 10),
            TextField(onChanged: (v) => setState(() => _text = v), decoration: const InputDecoration(hintText: 'xG, percentile, Twin…', prefixIcon: Icon(Icons.search_rounded))),
            if (found.isEmpty) Padding(padding: const EdgeInsets.only(top: 26), child: Text('Aucun mot ne correspond.', style: type(15.5, color: Night.muted))),
            for (final group in {for (final t in found) t.group}) ...[SectionTitle(group), for (final t in found) if (t.group == group) _term(t)],
          ],
        ),
      ),
    );
  }

  Widget _term(Term t) {
    final open = _open == t.label;
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Panel(
        color: open ? Night.raised : Night.mist,
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        onTap: () => setState(() => _open = open ? null : t.label),
        child: AnimatedSize(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          alignment: Alignment.topLeft,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(t.label, style: type(17, weight: 780, color: open ? Night.accent : Night.fg)),
              const SizedBox(height: 3),
              Text(t.short, style: type(14.5, color: Night.muted, height: 1.4)),
              if (open) ...[
                const SizedBox(height: 10),
                Text(t.text, style: type(15.5, height: 1.5)),
                if (t.formula != null) Padding(padding: const EdgeInsets.only(top: 10), child: Text(t.formula!, style: type(14.5, weight: 700, color: Night.accent))),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
