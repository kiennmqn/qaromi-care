import { Router } from 'express';

import type {
  Request,
  Response
} from 'express';

import type {
  RowDataPacket
} from 'mysql2';

import { db } from '../config/database.js';
import { requireAuth } from '../middleware/auth.js';


const router = Router();


// ============================================================
// TYPES
// ============================================================

interface DashboardStatsRow extends RowDataPacket {
  year_rev_total: number | string | null;
  year_rev_srv: number | string | null;
  year_rev_qar: number | string | null;

  year_tick_total: number | string | null;
  year_tick_comp: number | string | null;
  year_tick_proc: number | string | null;

  month_rev_total: number | string | null;
  month_rev_srv: number | string | null;
  month_rev_qar: number | string | null;

  month_tick_total: number | string | null;
  month_tick_comp: number | string | null;
  month_tick_proc: number | string | null;
}


interface RecentTicketRow extends RowDataPacket {
  id: number;

  ticket_type: string;

  customer_name: string;
  customer_phone: string | null;

  service_name: string | null;
  product_name: string | null;

  quantity: number | string | null;

  executor_name: string | null;

  referrer_name: string | null;
  referrer_dept_name: string | null;

  status: string;

  received_date: Date | string | null;
  execution_date: Date | string | null;

  revenue: number | string | null;
}

interface MonthlyRevenueRow extends RowDataPacket {
  month_number: number | string;
  service_revenue: number | string | null;
  qaromi_revenue: number | string | null;
}


// ============================================================
// HELPER
// ============================================================

function numberValue(
  value: number | string | null | undefined
): number {

  if (
    value === null ||
    value === undefined
  ) {
    return 0;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : 0;
}


// ============================================================
// GET /api/dashboard
// ============================================================

router.get(
  '/',
  requireAuth,

  async (
    req: Request,
    res: Response
  ) => {

    try {

      const user = req.authUser!;

      const isManager =
        user.role === 1 ||
        user.role === 2;


      // ======================================================
      // PHÂN QUYỀN DỮ LIỆU
      //
      // Admin / Manager:
      //    xem toàn bộ
      //
      // Unit User:
      //    ticket do đơn vị thực hiện
      //    HOẶC đơn vị giới thiệu
      // ======================================================

      let whereSql = '1 = 1';

      const params: Array<number> = [];


      if (!isManager) {

        const departmentId =
          user.departmentId ?? 0;

        whereSql = `
          (
            t.executor_dept_id = ?
            OR
            t.referrer_dept_id = ?
          )
        `;

        params.push(
          departmentId,
          departmentId
        );
      }


      // ======================================================
      // THỐNG KÊ NĂM + THÁNG
      // ======================================================

      const statsSql = `
        SELECT

          -- ==================================================
          -- NĂM HIỆN TẠI
          -- ==================================================

          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS year_rev_total,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND t.ticket_type = 'SERVICE'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS year_rev_srv,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND t.ticket_type = 'QAROMI'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS year_rev_qar,


          SUM(
            CASE
              WHEN
                YEAR(t.received_date) = YEAR(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS year_tick_total,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND YEAR(t.received_date) = YEAR(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS year_tick_comp,


          SUM(
            CASE
              WHEN
                t.status NOT IN (
                  'COMPLETED',
                  'CANCELLED',
                  'CANCEL_REQ'
                )
                AND YEAR(t.received_date) = YEAR(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS year_tick_proc,


          -- ==================================================
          -- THÁNG HIỆN TẠI
          -- ==================================================

          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
                AND MONTH(t.execution_date) = MONTH(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS month_rev_total,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND t.ticket_type = 'SERVICE'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
                AND MONTH(t.execution_date) = MONTH(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS month_rev_srv,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND t.ticket_type = 'QAROMI'
                AND YEAR(t.execution_date) = YEAR(CURDATE())
                AND MONTH(t.execution_date) = MONTH(CURDATE())
              THEN t.revenue
              ELSE 0
            END
          ) AS month_rev_qar,


          SUM(
            CASE
              WHEN
                YEAR(t.received_date) = YEAR(CURDATE())
                AND MONTH(t.received_date) = MONTH(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS month_tick_total,


          SUM(
            CASE
              WHEN
                t.status = 'COMPLETED'
                AND YEAR(t.received_date) = YEAR(CURDATE())
                AND MONTH(t.received_date) = MONTH(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS month_tick_comp,


          SUM(
            CASE
              WHEN
                t.status NOT IN (
                  'COMPLETED',
                  'CANCELLED',
                  'CANCEL_REQ'
                )
                AND YEAR(t.received_date) = YEAR(CURDATE())
                AND MONTH(t.received_date) = MONTH(CURDATE())
              THEN 1
              ELSE 0
            END
          ) AS month_tick_proc


        FROM tickets t

        WHERE ${whereSql}
      `;


      const [
        statsRows
      ] = await db.execute<
        DashboardStatsRow[]
      >(
        statsSql,
        params
      );


      const stats =
        statsRows[0];


      // ======================================================
      // 30 TICKET GẦN NHẤT
      // ======================================================

      const recentSql = `
        SELECT

          t.id,
          t.ticket_type,

          t.customer_name,
          t.customer_phone,

          s.name AS service_name,
          p.name AS product_name,

          t.quantity,

          ex.name AS executor_name,

          emp.full_name AS referrer_name,
          d.name AS referrer_dept_name,

          t.status,

          t.received_date,
          t.execution_date,

          t.revenue

        FROM tickets t

        LEFT JOIN services s
          ON t.service_id = s.id

        LEFT JOIN products p
          ON t.product_id = p.id

        LEFT JOIN departments ex
          ON t.executor_dept_id = ex.id

        LEFT JOIN employees emp
          ON t.referrer_emp_id = emp.id

        LEFT JOIN departments d
          ON t.referrer_dept_id = d.id

        WHERE ${whereSql}

        ORDER BY
          t.execution_date DESC,
          t.id DESC

        LIMIT 30
      `;


      const [
        recentRows
      ] = await db.execute<
        RecentTicketRow[]
      >(
        recentSql,
        params
      );

      // ======================================================
      // DOANH THU 12 THÁNG TRONG NĂM HIỆN TẠI
      // ======================================================

      const monthlyRevenueSql = `
        SELECT
          MONTH(t.execution_date) AS month_number,
          SUM(
            CASE WHEN t.ticket_type = 'SERVICE'
              THEN COALESCE(t.revenue, 0) ELSE 0 END
          ) AS service_revenue,
          SUM(
            CASE WHEN t.ticket_type = 'QAROMI'
              THEN COALESCE(t.revenue, 0) ELSE 0 END
          ) AS qaromi_revenue
        FROM tickets t
        WHERE ${whereSql}
          AND t.status = 'COMPLETED'
          AND YEAR(t.execution_date) = YEAR(CURDATE())
        GROUP BY MONTH(t.execution_date)
        ORDER BY month_number
      `;

      const [monthlyRevenueRows] = await db.execute<MonthlyRevenueRow[]>(
        monthlyRevenueSql,
        params
      );

      const monthlyRevenue = Array.from({ length: 12 }, (_, index) => {
        const monthNumber = index + 1;
        const row = monthlyRevenueRows.find(
          (item) => Number(item.month_number) === monthNumber
        );
        const service = numberValue(row?.service_revenue);
        const qaromi = numberValue(row?.qaromi_revenue);

        return {
          month: monthNumber,
          service,
          qaromi,
          total: service + qaromi
        };
      });


      // ======================================================
      // RESPONSE
      // ======================================================

      return res.json({

        success: true,

        scope: {
          isManager,

          departmentId:
            user.departmentId
        },


        stats: {

          year: {

            revenue: {
              total:
                numberValue(
                  stats?.year_rev_total
                ),

              service:
                numberValue(
                  stats?.year_rev_srv
                ),

              qaromi:
                numberValue(
                  stats?.year_rev_qar
                )
            },

            tickets: {
              total:
                numberValue(
                  stats?.year_tick_total
                ),

              completed:
                numberValue(
                  stats?.year_tick_comp
                ),

              processing:
                numberValue(
                  stats?.year_tick_proc
                )
            }

          },


          month: {

            revenue: {
              total:
                numberValue(
                  stats?.month_rev_total
                ),

              service:
                numberValue(
                  stats?.month_rev_srv
                ),

              qaromi:
                numberValue(
                  stats?.month_rev_qar
                )
            },

            tickets: {
              total:
                numberValue(
                  stats?.month_tick_total
                ),

              completed:
                numberValue(
                  stats?.month_tick_comp
                ),

              processing:
                numberValue(
                  stats?.month_tick_proc
                )
            }

          }

        },

        charts: {
          monthlyRevenue
        },


        recentTickets:
          recentRows.map(
            (ticket) => ({

              id:
                Number(ticket.id),

              ticketType:
                ticket.ticket_type,

              customerName:
                ticket.customer_name,

              customerPhone:
                ticket.customer_phone,

              serviceName:
                ticket.service_name,

              productName:
                ticket.product_name,

              quantity:
                numberValue(
                  ticket.quantity
                ),

              executorName:
                ticket.executor_name,

              referrerName:
                ticket.referrer_name,

              referrerDepartmentName:
                ticket.referrer_dept_name,

              status:
                ticket.status,

              receivedDate:
                ticket.received_date,

              executionDate:
                ticket.execution_date,

              revenue:
                numberValue(
                  ticket.revenue
                )

            })
          )

      });


    } catch (error) {

      console.error(
        'DASHBOARD ERROR:',
        error
      );


      return res.status(500).json({

        success: false,

        message:
          'Không thể tải dữ liệu Dashboard'

      });

    }

  }
);


export default router;
