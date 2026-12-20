FROM scratch
COPY index.html styles.css puzzle-link.js /
COPY sudoku/ /sudoku/
COPY killer-sudoku/ /killer-sudoku/
COPY nonogram/ /nonogram/
