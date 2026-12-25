"""The free blank borewell bill as Excel for drillrig.in/borewell-bill-format.html: python scripts/bill-format-excel.py
Sheet 1 "Bill": type feet and rate, it adds up. Sheet 2 "Example": the 450 ft bill of the page, the same numbers."""
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.worksheet.datavalidation import DataValidation

RS = '[>=10000000]"₹"##\\,##\\,##\\,##0;[>=100000]"₹"##\\,##\\,##0;"₹"##,##0'
line = Side(style='thin', color='94A3B8')
box = Border(left=line, right=line, top=line, bottom=line)
soft = PatternFill('solid', fgColor='ECFDF3')
typed = PatternFill('solid', fgColor='FFFBEB')
GREEN = '14532D'

BLANK = [('1 to 300 ft', None, None), ('301 to 400 ft', None, None), ('401 to 500 ft', None, None), ('501 to 600 ft', None, None), ('601 to 700 ft', None, None),
         ('7" casing pipe', None, None), ('10" casing pipe', None, None), ('Bore bata', None, None), ('Flushing', None, None), ('Transport', None, None), ('', None, None), ('', None, None)]
EX = [('1 to 300 ft', 300, 90), ('301 to 400 ft', 100, 100), ('401 to 450 ft', 50, 110), ('7" casing pipe', 40, 400), ('Bore bata', None, 2000)]


def sheet(ws, head, rows, advance):
    for col, w in zip('ABCD', (34, 12, 12, 18)):
        ws.column_dimensions[col].width = w
    ws['A1'] = 'BILL'
    ws.merge_cells('A1:D1')
    ws['A1'].font = Font(bold=True, size=16, color=GREEN)
    ws['A1'].alignment = Alignment(horizontal='center')
    for i, (label, value) in enumerate(head, 2):
        ws.cell(i, 1, label).font = Font(bold=True)
        ws.merge_cells(start_row=i, start_column=2, end_row=i, end_column=4)
        c = ws.cell(i, 2, value)
        c.fill, c.alignment = typed, Alignment(horizontal='left')
        for k in range(1, 5):
            ws.cell(i, k).border = box
    top = len(head) + 3
    for k, t in enumerate(('Particulars', 'Feet', 'Rate', 'Amount'), 1):
        c = ws.cell(top, k, t)
        c.font, c.fill, c.border, c.alignment = Font(bold=True, color=GREEN), soft, box, Alignment(horizontal='left' if k == 1 else 'right')
    first = top + 1
    for i, (name, feet, rate) in enumerate(rows, first):
        for k, v in enumerate((name, feet, rate), 1):
            c = ws.cell(i, k, v)
            c.border, c.fill = box, typed
        # feet x rate; a charge without feet (bata, transport): only the rate is typed
        c = ws.cell(i, 4, f'=IF(C{i}="","",IF(B{i}="",1,B{i})*C{i})')
        c.border = box
        ws.cell(i, 3).number_format = RS
        c.number_format = RS
    last = first + len(rows) - 1
    t = last + 1
    for i, (label, value) in enumerate((('Total', f'=SUM(D{first}:D{last})'), ('Advance paid', advance), ('Balance to pay', f'=D{t}-D{t + 1}')), t):
        ws.merge_cells(start_row=i, start_column=1, end_row=i, end_column=3)
        ws.cell(i, 1, label)
        ws.cell(i, 4, value).number_format = RS
        for k in range(1, 5):
            c = ws.cell(i, k)
            c.border, c.font = box, Font(bold=True, size=13 if i == t + 2 else 11, color='FFFFFF' if i == t + 2 else '000000')
            if i == t + 2:
                c.fill = PatternFill('solid', fgColor=GREEN)
    ws.cell(t + 1, 4).fill = typed
    ws.cell(t + 4, 1, 'Customer signature')
    ws.cell(t + 4, 3, 'For the business')
    ws.cell(t + 6, 1, 'Type in the yellow boxes. A charge without feet: type only the rate. Made free by drillrig.in').font = Font(size=9, color='475569')
    number = DataValidation(type='decimal', operator='greaterThanOrEqual', formula1='0', allow_blank=True, showErrorMessage=True, errorTitle='Numbers only', error='Type a number, without ₹ or ft.')
    ws.add_data_validation(number)
    number.add(f'B{first}:C{last}')
    number.add(f'D{t + 1}')
    ws.page_setup.paperSize, ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 9, 1, 1
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.print_options.horizontalCentered = True
    ws.sheet_view.showGridLines = False


KEYS = ('Business', 'Mobile', 'Bill no.', 'Date', 'Customer', 'Customer mobile', 'Bore site', 'Work (new bore / re-bore, bit size, feet)')
wb = Workbook()
sheet(wb.active, [(k, None) for k in KEYS], BLANK, None)
wb.active.title = 'Bill'
sheet(wb.create_sheet('Example'), list(zip(KEYS, ('Sample Borewells, Namakkal', '98765 43210', 101, '25 Dec 2026', 'Ravi', '98765 00000', 'Paramathi', 'New bore, 6.5", 450 ft'))), EX, 20000)
wb.properties.title, wb.properties.creator = 'Borewell bill format', 'DrillRig'
wb.save('public/borewell-bill-format.xlsx')
