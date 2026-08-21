export interface ExcelSheet {
    name: string;
    title: string;
    headers: string[];
    widths: number[];
    rows: Array<Array<string | number | null>>;
    currencyColumns?: number[];
}

async function loadExcelJs() {
    const current = (window as any).ExcelJS;
    if (current) return current;

    await new Promise<void>((resolve, reject) => {
        const existing = document.querySelector<HTMLScriptElement>('script[data-qaromi-exceljs="1"]');
        if (existing) {
            existing.addEventListener('load', () => resolve(), { once: true });
            existing.addEventListener('error', () => reject(new Error('Không tải được ExcelJS')), { once: true });
            return;
        }

        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
        script.async = true;
        script.dataset.qaromiExceljs = '1';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Không tải được thư viện xuất Excel'));
        document.head.appendChild(script);
    });

    if (!(window as any).ExcelJS) throw new Error('ExcelJS chưa sẵn sàng');
    return (window as any).ExcelJS;
}

function styleSheet(sheet: any, config: ExcelSheet) {
    sheet.addRow([config.title]);
    sheet.mergeCells(1, 1, 1, config.headers.length);

    const title = sheet.getCell(1, 1);
    title.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } };
    title.alignment = { vertical: 'middle', horizontal: 'center' };
    title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1976D2' } };
    sheet.getRow(1).height = 28;

    sheet.addRow(config.headers);
    const header = sheet.getRow(2);
    header.height = 26;

    header.eachCell((cell: any) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF455A64' } };
        cell.border = {
            top: { style: 'thin', color: { argb: 'FFB0BEC5' } },
            left: { style: 'thin', color: { argb: 'FFB0BEC5' } },
            bottom: { style: 'thin', color: { argb: 'FFB0BEC5' } },
            right: { style: 'thin', color: { argb: 'FFB0BEC5' } }
        };
    });

    config.widths.forEach((width, index) => sheet.getColumn(index + 1).width = width);
    sheet.views = [{ state: 'frozen', ySplit: 2 }];
    sheet.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: config.headers.length } };

    config.rows.forEach(values => sheet.addRow(values));

    for (let rowIndex = 3; rowIndex <= sheet.rowCount; rowIndex++) {
        const row = sheet.getRow(rowIndex);
        row.eachCell((cell: any) => {
            cell.alignment = { vertical: 'middle', wrapText: true };
            cell.border = {
                top: { style: 'thin', color: { argb: 'FFE0E0E0' } },
                left: { style: 'thin', color: { argb: 'FFE0E0E0' } },
                bottom: { style: 'thin', color: { argb: 'FFE0E0E0' } },
                right: { style: 'thin', color: { argb: 'FFE0E0E0' } }
            };
        });

        for (const column of config.currencyColumns || []) {
            row.getCell(column).numFmt = '#,##0 "đ"';
        }
    }
}

export async function exportXlsx(filename: string, sheets: ExcelSheet[]) {
    const ExcelJS = await loadExcelJs();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'QAROMI CARE';
    workbook.created = new Date();

    for (const config of sheets) {
        const sheet = workbook.addWorksheet(config.name.slice(0, 31));
        styleSheet(sheet, config);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename.replace(/[\\/:*?"<>|]/g, '_');
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
}
