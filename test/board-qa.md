# Board editor browser checks

Build and serve the app as described in the [README](../README.md).

- Open the app without a FEN. The two kings should be on the board in Edit mode, and spare pieces should be active. Switch to Play, select e1 to see its legal destinations, play Ke2 and Ke7, and use the move-line buttons and arrow keys to step through both moves. Go to the start and play Kd2 instead. The old continuation should disappear.
- In Play mode, click or drag a piece onto a friendly piece, try moving the wrong side, and drag a piece off the board. The board, mode, and move line should stay unchanged, and the dimmed spare pieces should not be draggable. Switch to Edit: even a normally legal move should leave the turn unchanged. Try a spare king on another square and confirm that the original king moves rather than duplicating. Drag a piece off the board to delete it. Clear should restore the two kings and switch to Edit without flipping the board.
- Apply an unparseable FEN: the input should show an error without changing the board or URL. Apply `8/8/8/8/8/8/8/4K3 w - - 0 1`: the board should load in Edit mode with a missing-king message. Reload the resulting URL to verify the same setup opens.
- Apply `1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1` and drag a7 to b8. On either orientation the choices should extend from b8 inward. Cancel with Escape, then repeat and cancel by clicking outside the choices: both pieces, the URL, and the empty move line should be restored. Repeat and choose knight: b8 should contain a knight and the line should read `1. axb8=N`.
- Flip the board at desktop and phone widths. The lowercase file labels should follow the file order, and the left-side rank labels should stay in their square corners. In both orientations, verify that light squares have dark labels and dark squares have light labels. The six spare pieces should be centered above and below the board.

## Shared lines

- Open the shared-line example in the [README](../README.md). The board should start at the root with all three moves loaded. Step forward and back: the FEN field and Raw JSON link should follow the cursor while the address bar keeps the complete line.
- From the root, play `g4` to retain the continuation or `g3` to replace it. Clear should remove `moves` from the URL. In the original URL, replace `h1g2` with `h1h8`; the app should keep the root and reject the whole line with a notice for ply 2.

## Probing

- Apply `8/8/8/8/8/2K5/6P1/7k w - - 0 1`. Expect `KPb_K`, a “Promotion in 9” outcome badge with the distance explained in plies below it, and `g4` at the top of Winning moves with a “Promotion in 8” badge. The clickable table name (without an underline) and piece count should sit on the top border opposite “Outcome”. The Win badge should be on the left and “Promotion in 9” on the right. Hover or focus it to show an arrow. Click it to play, then go back and try Space from the board.
- For checkmate, stalemate, and insufficient material, verify the Outcome panel shows two badges: “Loss” + “Checkmate”, “Draw” + “Stalemate”, or “Draw” + “Insufficient material”. The first badge should be bold. Below the badges, expect “White wins.”, “White has stalemated black.” (swap colors as appropriate), or “Checkmate is impossible.”, respectively.
- With a throttled or delayed API, change the position while the last outcome is visible. The old rows should immediately stop accepting clicks, the arrow should disappear, and Space must not play an old move. Change the position again before the first probe finishes; only the latest result should appear.
- An invalid setup or a position with more than 8 pieces should show a local message without a request. With a local API, try a missing table and a stopped server: the former should show missing data and the latter should offer Retry.

## Layout and keyboard

- Resize through 719 px and 720 px. The outcome should stay above the tabs and move from below the editor to its right. At 320 px, check for horizontal overflow; the FEN input should still fit beside Apply.
- Check that Flip and Play/Edit appear together before the king buttons and Clear, with extra space between the two groups. At desktop width, the king buttons should show text; at phone width, they should show only the kings while keeping their accessible names. Activate both and check that the pressed state follows the side to move.
- Tab into the tab strip. Left/Right should wrap between tabs, and Home/End should select the first/last tab without navigating the move line. Tab again to enter the selected panel. The board and URL should not change. Activating About in the status bar should focus its tab; following the page title should return to the default position in Edit mode on Moves.
- With a ready result in Moves, click Play or Edit with the mouse, then press Space. It should play the top move. Activate a mode button with Space or Enter instead: focus should stay on that button and the board should not play a move.
- At phone width, drag a board piece in Play, then switch to Edit to place a spare piece. Return to Play and trigger promotion on a flipped board. Choose a piece by touch or use Tab and Enter on the picker.

## Statistics and About

- On the default board, open Statistics and check the longest wins for 3, 4, 5, and 6 pieces. Each position should have a chip before its EPD matching the record's `table` in Raw JSON, if present. Clicking a record should load that position and open Moves. Until you open Statistics, there should be no `/stats` requests.
- Apply `8/8/8/8/8/2K5/6P1/7k w - - 0 1` and click the outcome table name. Check that both `KPb_K` and `KP_K` appear with outcome counts and clickable record positions. Switch to Black to move and verify the table, material, and outcome labels change. Reopening Statistics for a cached selector should not make another request.
- Use a local API with incomplete stats to check that availability is shown as “X of Y tables” rather than zero outcomes. A long record list should scroll without moving its Raw JSON link. Check that About links to the same source revision as the status bar and that Licenses opens the rendered Markdown on GitHub.
